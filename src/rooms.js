// The light inside buildings. By night each room is lit by its own tubes and bulbs, from where they hang; by day by what
// comes in at its windows and door. It falls off with distance, corners and the foot of things are darker, furniture
// throws soft shadows on the floor (worked out once, while the game loads) and people throw them as they move. Whatever
// is in a room gets it: walls, furniture, men, guns, things lying about. Shoot a tube out, or cut the base's power, and
// its light goes. The shader is in merge.js's roomLit; here is what it reads.
import * as THREE from 'three';
import { WORLD_AT } from './carry.js';

const W = 16, LAMPS = 6, OPEN = 6, PEOPLE = 4;
const tex = (data, w, h, format, type) => { const t = new THREE.DataTexture(data, w, h, format, type); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
export const roomU = {
  uRooms: { value: tex(new Float32Array(W * 4), W, 1, THREE.RGBAFormat, THREE.FloatType) }, // a row for each building: see build
  uRoomMap: { value: tex(new Uint8Array(1), 1, 1, THREE.RedFormat, THREE.UnsignedByteType) }, // which building stands where, on a 2 m grid
  uRoomMapAt: { value: new THREE.Vector3(0, 0.5, 1) }, // half the island, cells per metre, cells across
  uRoomSh: { value: tex(new Uint8Array(4), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType) }, // floor shadows: r from the lamps, g the foot of things, b from the windows
  uLampOn: { value: 0 }, uLampLow: { value: 0 }, uDeep: { value: 1 }, // (uDeep: against the open sky's light, how much less or more of it makes the same dimness down in the bunker at any hour)
  uDayIn: { value: new THREE.Color(0, 0, 0) }, // the lamps' strength by the hour, and the colour of the daylight outside
  uFolk: { value: Array.from({ length: PEOPLE }, () => new THREE.Vector4(0, 0, 0, 0)) }, uFolkN: { value: 0 },
};
export const ROOM_VERT = `
  uniform highp sampler2D uRooms; uniform sampler2D uRoomMap; uniform vec3 uRoomMapAt; attribute float indoor; varying float vRoom;
`;
export const ROOM_VERT_MAIN = `
  { vRoom = indoor; vec3 ro = modelMatrix[3].xyz;
    if (indoor < 0.5 && dot(ro, ro) > 0.01) { // a thing of its own (a man, a gun, a box on the floor): the building it stands in, if any
      ivec2 rc = ivec2((ro.xz + uRoomMapAt.x) * uRoomMapAt.y); if (rc.x >= 0 && rc.y >= 0 && rc.x < int(uRoomMapAt.z) && rc.y < int(uRoomMapAt.z)) { int id = int(texelFetch(uRoomMap, rc, 0).r * 255.0 + 0.5);
        if (id > 0) { vec4 bb = texelFetch(uRooms, ivec2(0, id - 1), 0), fy = texelFetch(uRooms, ivec2(1, id - 1), 0); for (int up = 0; up < 5; up++) { if (ro.y <= fy.y || id <= 1) break; float lid = floor(texelFetch(uRooms, ivec2(${W - 1}, id - 1), 0).a * 0.1 + 0.001); id = lid > 0.5 ? int(lid + 0.5) : id - 1; bb = texelFetch(uRooms, ivec2(0, id - 1), 0); fy = texelFetch(uRooms, ivec2(1, id - 1), 0); } // (over that one: the room above it, if there is one, is the one before it; or, over several such stacks, the one they all name)
        float by = mod(texelFetch(uRooms, ivec2(${W - 1}, id - 1), 0).a, 10.0); bb += vec4(-by, -by, by, by); // (rooms wall to wall: a step past one's edge is still its light)
        if (ro.x > bb.x && ro.x < bb.z && ro.z > bb.y && ro.z < bb.w && ro.y > fy.x - 1.0 && ro.y < fy.y) vRoom = float(id) + 0.25; } } // (and a quarter: that it is such a thing, and not part of the building)
    } }`;
export const ROOM_FRAG = `
  uniform highp sampler2D uRooms; uniform sampler2D uRoomSh; uniform float uLampOn, uLampLow, uFolkN, uDeep; uniform vec3 uDayIn; uniform vec4 uFolk[${PEOPLE}]; varying float vRoom;
  // how much of the light from L away gets past the people standing about
  float folk(vec3 P, vec3 L) {
    float k = 1.0; for (int i = 0; i < ${PEOPLE}; i++) { if (float(i) >= uFolkN) break; vec4 f = uFolk[i]; vec2 a = f.xz - P.xz; float ll = dot(L.xz, L.xz), t = clamp(dot(a, L.xz) / max(ll, 1e-3), 0.0, 1.0), y = P.y + L.y * t - f.y, far = t * length(L);
      if (dot(a, a) < 0.2 && P.y > f.y + 0.05 && fract(vRoom + 0.05) > 0.15) continue; // (not on himself; on the wall he stands against, yes)
      float w = 0.07 + far * 0.13; k *= 1.0 - 0.85 * (1.0 - smoothstep(0.17 - w * 0.4, 0.17 + w, length(a - L.xz * t))) * (1.0 - smoothstep(f.w - 0.12, f.w + 0.1 + w, y)) * smoothstep(-0.1, 0.02, y + 0.06); }
    return k; }
  // ao: how enclosed the point is; returns the room's own light on it
  vec3 roomLight(vec3 P, vec3 N, int r, out float ao) {
    vec4 bb = texelFetch(uRooms, ivec2(0, r), 0), fy = texelFetch(uRooms, ivec2(1, r), 0), sh = vec4(0.0); vec3 A = abs(N);
    vec3 lo = P - vec3(bb.x, fy.x, bb.y), hi = vec3(bb.z, fy.y, bb.w) - P, q = 1.0 - 0.5 * (exp(-max(lo, 0.0) * 3.4) + exp(-max(hi, 0.0) * 3.4)); q = mix(q, vec3(1.0), smoothstep(0.35, 0.8, A)); ao = q.x * q.y * q.z;
    if (N.y > 0.7 && lo.y < 0.09) { vec4 at = texelFetch(uRooms, ivec2(2, r), 0); sh = texture2D(uRoomSh, at.xy + clamp((P.xz - bb.xy) / (bb.zw - bb.xy), 0.0, 1.0) * at.zw); ao *= 1.0 - 0.8 * sh.g; sh.r = max(sh.r, sh.g * 0.55); sh.b = max(sh.b, sh.g * 0.6); }
    for (int i = 0; i < ${PEOPLE}; i++) { if (float(i) >= uFolkN) break; vec2 a = uFolk[i].xz - P.xz; if (lo.y < 0.09 && N.y > 0.7 && abs(uFolk[i].y - P.y) < 0.8) ao *= 1.0 - 0.55 * exp(-dot(a, a) * 9.0); }
    vec4 own = texelFetch(uRooms, ivec2(${W - 1}, r), 0); vec3 E = vec3(0.0); float sum = 0.0, on = own.g > 0.5 ? uLampLow : uLampOn; // (deep underground they burn day and night)
    if (on > 0.0 && fy.w > 0.0) {
      for (int i = 0; i < ${LAMPS}; i++) { if (float(i) >= fy.z) break; vec4 l = texelFetch(uRooms, ivec2(3 + i, r), 0); float I = abs(l.w); if (I <= 0.0) continue;
        vec3 L = l.xyz - P; float d2 = dot(L, L), c = max((dot(N, L) / sqrt(d2) + 0.12) / 1.12, 0.0), a = I / (0.7 + d2); sum += a; vec3 col = l.w > 0.0 ? vec3(1.0, 0.80, 0.55) : vec3(0.93, 1.0, 0.95);
        float under = l.w > 0.0 ? 1.0 : mix(0.16, 1.0, smoothstep(-0.75, 0.12, L.y / sqrt(d2))); // (a tube hangs under its tray: little of it goes up)
        E += col * a * c * under * folk(P, L); }
      E = E * (1.0 - 0.94 * sh.r) + vec3(1.0, 0.93, 0.82) * sum * 0.085 * ao * (0.8 + 0.2 * N.y); E *= on * 2.5; if (own.b > 0.5) E *= vec3(mod(own.b, 64.0), mod(floor(own.b / 64.0), 64.0), floor(own.b / 4096.0)) / 32.0; // (lamps of another colour)
    }
    if (uDayIn.r + uDayIn.g > 0.001) { vec3 D = vec3(0.0); float all = 0.0;
      for (int i = 0; i < ${OPEN}; i++) { vec4 o = texelFetch(uRooms, ivec2(${3 + LAMPS} + i, r), 0); if (o.w <= 0.0) break; float dir = floor(o.w / 10.0), area = o.w - dir * 10.0; vec3 n = dir < 0.5 ? vec3(1.0, 0.0, 0.0) : dir < 1.5 ? vec3(-1.0, 0.0, 0.0) : dir < 2.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 0.0, -1.0);
        vec3 L = o.xyz - P; float d2 = dot(L, L), dl = sqrt(d2), a = area / (area * 0.6 + d2); all += area; D += a * max(dot(-L, n) / dl + 0.1, 0.0) * max((dot(N, L) / dl + 0.25) / 1.25, 0.0) * mix(1.0, folk(P, L), 0.7); }
      E += uDayIn * (D * (1.0 - 0.75 * sh.b) * 1.25 + min(all, 3.0) * 0.03 * ao); }
    return E; }
`;
export const ROOM_FRAG_MAIN = `
  if (vRoom > 0.5) { float rao; vec3 vRw = ${WORLD_AT}, rN = normalize((vec4(normal, 0.0) * viewMatrix).xyz), rE = roomLight(vRw, rN, int(vRoom + 0.5) - 1, rao);
    float low = texelFetch(uRooms, ivec2(${W - 1}, int(vRoom + 0.5) - 1), 0).g; if (low > 0.5) reflectedLight.directDiffuse *= 0.0; else // (no sun ever comes down there)
    { vec4 rb = texelFetch(uRooms, ivec2(0, int(vRoom + 0.5) - 1), 0); vec4 rw = vec4(vRw.xz - rb.xy, rb.zw - vRw.xz); float rq = min(min(rw.x, rw.y), min(rw.z, rw.w)); if (rq > -0.06) reflectedLight.directDiffuse *= rN.y > 0.7 ? smoothstep(0.05, 0.13, rq) : abs(rN.y) > 0.5 ? 1.0 : rq < 0.03 && texelFetch(uRooms, ivec2(${W - 1}, int(vRoom + 0.5) - 1), 0).r > 0.5 ? 0.0 : smoothstep(0.1, 0.24, abs(rN.x) > abs(rN.z) ? min(rw.y, rw.w) : min(rw.x, rw.z)); } // (the sun's shadow map lets a thread of light in under the walls, and a saw's teeth of it at the corners; canvas is so thin that none of what falls on its inside is real)
    reflectedLight.indirectDiffuse *= (low > 0.5 ? (uLampLow > 0.0 ? 0.11 : 0.34) * uDeep : 0.34) * rao; 
#ifdef LIGHT_AMP
 rE *= LIGHT_AMP;
#endif
 reflectedLight.indirectDiffuse += diffuseColor.rgb * rE; }`; // (little of the open sky's light gets in here)

// The glow round a window by night (world.js wall): there only while a lamp burns in the room behind it. Each corner works out the
// middle of its window, and looks up the building a step in from that.
export function paneLit(mat) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRooms: roomU.uRooms, uRoomMap: roomU.uRoomMap, uRoomMapAt: roomU.uRoomMapAt });
    sh.vertexShader = `uniform highp sampler2D uRooms; uniform sampler2D uRoomMap; uniform vec3 uRoomMapAt; varying float vPane;\n` + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  { vec3 pn = normalize(normal), pc = position - vec3(pn.z, 0.0, -pn.x) * (uv.x - 0.5) * 2.99 - vec3(0.0, (uv.y - 0.5) * 3.12, 0.0) - pn * 0.6; vPane = 0.0; ivec2 rc = ivec2((pc.xz + uRoomMapAt.x) * uRoomMapAt.y);
    if (rc.x >= 0 && rc.y >= 0 && rc.x < int(uRoomMapAt.z) && rc.y < int(uRoomMapAt.z)) { int id = int(texelFetch(uRoomMap, rc, 0).r * 255.0 + 0.5);
      if (id > 0) { vec4 bb = texelFetch(uRooms, ivec2(0, id - 1), 0), fy = texelFetch(uRooms, ivec2(1, id - 1), 0); for (int up = 0; up < 5; up++) { if (pc.y <= fy.y || id <= 1) break; id--; bb = texelFetch(uRooms, ivec2(0, id - 1), 0); fy = texelFetch(uRooms, ivec2(1, id - 1), 0); }
        if (pc.x > bb.x - 0.3 && pc.x < bb.z + 0.3 && pc.z > bb.y - 0.3 && pc.z < bb.w + 0.3 && pc.y > fy.x - 1.0 && pc.y < fy.y && fy.w > 0.0) for (int i = 0; i < ${LAMPS}; i++) { if (float(i) >= fy.z) break; if (texelFetch(uRooms, ivec2(3 + i, id - 1), 0).w != 0.0) vPane = 1.0; } } } }`);
    sh.fragmentShader = 'varying float vPane;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vPane;');
  };
  mat.customProgramCacheKey = () => 'paneLit'; return mat;
}

// ---- built once, when everything is furnished ----
const hull = (p) => { p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = []; for (const q of [p, p.slice().reverse()]) { const s = h.length; for (const v of q) { while (h.length >= s + 2 && c(h[h.length - 2], h[h.length - 1], v) <= 0) h.pop(); h.push(v); } h.pop(); } return h; };
export class Rooms {
  constructor(world, half) {
    this.w = world; const H = world.houses, n = H.length, D = (this.data = new Float32Array(W * 4 * Math.max(1, n))), occ = world.occ || [], lights = (world.lights || []).filter((l) => l.at);
    const set = (r, i, a, b, c, d) => D.set([a, b, c, d], (r * W + i) * 4), cols = Math.ceil(Math.sqrt(n)) || 1, CELL = 128, SX = cols * CELL, SY = Math.ceil(n / cols) * CELL || CELL, done = world.isle && world.isle.get('roomSh'); // (done: the floors' shadows, made ready beforehand: islebake.js)
    const cv = done ? null : document.createElement('canvas'), x = done ? null : ((cv.width = SX), (cv.height = SY), cv.getContext('2d', { willReadFrequently: true }));
    if (x) { x.fillStyle = '#000'; x.fillRect(0, 0, SX, SY); x.globalCompositeOperation = 'lighter'; } this.lamps = [];
    H.forEach((h, r) => {
      const t = h.canvas || 0.25, X0 = h.minX + t, X1 = h.maxX - t, Z0 = h.minZ + t, Z1 = h.maxZ - t, fy = h.y0 + 1.2, cy = h.top - 0.3, in3 = (p) => p.x > h.minX && p.x < h.maxX && p.z > h.minZ && p.z < h.maxZ && p.y > (h.lit0 ?? h.y0) && p.y < h.top;
      const L = lights.filter((l) => in3(l.at)), S = this.share(L), c0 = (r % cols) * CELL, r0 = Math.floor(r / cols) * CELL;
      set(r, 0, X0, Z0, X1, Z1); set(r, 1, fy, cy, S.length, 1); set(r, W - 1, h.canvas ? 1 : 0, h.deep ? 1 : 0, h.tint ? h.tint.map((v) => Math.min(63, Math.round(v * 32))).reduce((s, v, i) => s + v * 64 ** i, 0) : 0, (h.tint ? 1.1 : 0) + (h.up ? 10 * (H.indexOf(h.up) + 1) : 0)); set(r, 2, (c0 + 1) / SX, (r0 + 1) / SY, (CELL - 2) / SX, (CELL - 2) / SY);
      S.forEach((ls, i) => { for (const l of ls) l.room = r; const e = { ls, o: (r * W + 3 + i) * 4, p: ls[0].kind === 'tube' ? -1.15 : 0.85 }; this.lamps.push(e); this.burn(e); });
      const O = (h.open || []).slice(0, OPEN); O.forEach((o, i) => set(r, 3 + LAMPS + i, o.x, o.y, o.z, Math.min(9.9, o.area) + 10 * o.dir));
      if (done) return;
      // the floor's shadows: everything that stands on it, thrown away from each light several times over from a little to
      // either side, as light from something with a size to it is: sharp at the foot of a thing and soft further off
      const px = (a) => c0 + 1 + (a - X0) / (X1 - X0) * (CELL - 2), pz = (a) => r0 + 1 + (a - Z0) / (Z1 - Z0) * (CELL - 2), mine = occ.filter((o) => o.maxX > X0 && o.minX < X1 && o.maxZ > Z0 && o.minZ < Z1 && o.y0 < cy && o.y1 > fy - 0.1 && (o.maxX - o.minX) * (o.maxZ - o.minZ) + (o.y1 - o.y0) * 0.1 > 0.02);
      x.save(); x.beginPath(); x.rect(c0, r0, CELL, CELL); x.clip();
      const cast = (lx, ly, lz) => { x.beginPath(); for (const o of mine) { const P = []; for (const y of [o.y0, o.y1]) { const k = Math.min(9, (ly - fy) / Math.max(0.05, ly - Math.max(fy, y))); for (const a of [o.minX, o.maxX]) for (const b of [o.minZ, o.maxZ]) P.push([px(lx + (a - lx) * k), pz(lz + (b - lz) * k)]); } if (o.y0 > ly - 0.05) continue; hull(P).forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); } x.fill('nonzero'); };
      const N = 5; for (const l of L) for (let s = 0; s < N; s++) { const long = l.kind === 'tube', u = (s / (N - 1) - 0.5) * (long ? 1.15 : 0.22), v = Math.sin(s * 2.4) * 0.09, ax = long && l.h.x > l.h.z; x.fillStyle = `rgba(255,0,0,${1 / (N * L.length)})`; cast(l.at.x + (ax ? u : v), l.at.y, l.at.z + (ax ? v : u)); }
      for (const o of O) for (let s = 0; s < 5; s++) { const u = (s / 4 - 0.5) * Math.min(3, o.area * 0.6); x.fillStyle = `rgba(0,0,255,${1 / (5 * O.length)})`; cast(o.x + (o.dir > 1 ? u : 0), o.y + 0.35, o.z + (o.dir > 1 ? 0 : u)); }
      x.fillStyle = 'rgba(0,255,0,0.085)'; for (const o of mine) if (o.y0 < fy + 0.5 && o.y1 > fy + 0.12) for (const e of [0.02, 0.05, 0.09, 0.14, 0.2, 0.28, 0.38, 0.5, 0.64].map((v) => v * Math.min(1.15, 0.3 + (o.y1 - fy) * 0.75))) x.fillRect(px(o.minX - e), pz(o.minZ - e), px(o.maxX + e) - px(o.minX - e), pz(o.maxZ + e) - pz(o.minZ - e));
      x.restore();
    });
    const dark = done || new Uint8Array(x.getImageData(0, 0, SX, SY).data.buffer); if (world.rec) world.rec.roomSh = dark;
    const t = new THREE.DataTexture(dark, SX, SY); t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; roomU.uRoomSh.value = t;
    roomU.uRooms.value = this.tex = tex(D, W, Math.max(1, n), THREE.RGBAFormat, THREE.FloatType);
    const M = Math.ceil(half), map = new Uint8Array(M * M); H.forEach((h, r) => { if (r > 254) return; for (let j = Math.floor((h.minZ + half) / 2); j <= (h.maxZ + half) / 2; j++) for (let i = Math.floor((h.minX + half) / 2); i <= (h.maxX + half) / 2; i++) if (i >= 0 && j >= 0 && i < M && j < M && !(h.tint && (i * 2 + 1 - half < h.minX || i * 2 + 1 - half > h.maxX || j * 2 + 1 - half < h.minZ || j * 2 + 1 - half > h.maxZ))) map[j * M + i] = r + 1; }); // (tint: the station's, wall to wall: a square on the edge goes to the room that has most of it)
    roomU.uRoomMap.value = tex(map, M, M, THREE.RedFormat, THREE.UnsignedByteType); roomU.uRoomMapAt.value.set(half, 0.5, M); this.t = 0;
  }
  // A room has places for six lamps. Where more hang in it, neighbours share one: a light between them as strong as those of them still burning.
  share(L) {
    const S = L.map((l) => [l]), mid = (s, k) => s.reduce((a, l) => a + l.at[k], 0) / s.length;
    while (S.length > LAMPS) { let bd = 1e9, bi = 0, bj = 1; for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const d = ((mid(S[i], 'x') - mid(S[j], 'x')) ** 2 + (mid(S[i], 'y') - mid(S[j], 'y')) ** 2 + (mid(S[i], 'z') - mid(S[j], 'z')) ** 2 + 0.1) * S[i].length * S[j].length * (S[i][0].kind === S[j][0].kind ? 1 : 100); if (d < bd) { bd = d; bi = i; bj = j; } } S[bi].push(...S.splice(bj, 1)[0]); }
    return S;
  }
  // what is left of a place's light, into the table the shader reads; whether that has changed
  burn(e) {
    const D = this.data, on = e.ls.filter((l) => !l.dead), v = Math.fround(e.p * on.length); if (D[e.o + 3] === v) return false; D[e.o + 3] = v;
    if (on.length) ['x', 'y', 'z'].forEach((k, i) => { D[e.o + i] = on.reduce((a, l) => a + l.at[k], 0) / on.length - (i === 1 ? 0.03 : 0); }); return true;
  }
  find(p) { return this.w.houses.findIndex((h) => p.x > h.minX && p.x < h.maxX && p.z > h.minZ && p.z < h.maxZ && p.y > h.y0 - 0.5 && p.y < h.top); }
  // how much daylight reaches this place in at the doors and windows, 0 to 1 (at noon)
  spill(p) { const h = this.w.houses[this.find(p)]; let s = 0; if (h) for (const o of h.open || []) s += o.area / (o.area * 0.6 + (o.x - p.x) ** 2 + (o.z - p.z) ** 2); return Math.min(1, s); }
  // how brightly a man standing here is lit by the room, about 0 to 1 (for the gun in first person); 0 outdoors
  at(p) { const r = this.find(p); return r < 0 ? 0 : Math.min(1, this.burning(p, r) * (this.w.houses[r].deep ? roomU.uLampLow : roomU.uLampOn).value); }
  // is he plain to see by the lamps of the room he is in, for the guards: whatever the player's own goggles make of it.
  shines(p) { const r = this.find(p); return r >= 0 && this.burning(p, r) > 0.06; }
  // a room that has lamps, and not one of them burning
  out(p) { const r = this.find(p); if (r < 0) return false; const D = this.data, o = r * W * 4, n = D[o + 6]; if (!n) return false; for (let i = 0; i < n; i++) if (D[o + (3 + i) * 4 + 3]) return false; return true; }
  // what the lamps that still burn in that room throw on him; none on its roof
  burning(p, r) {
    const D = this.data, o = r * W * 4; let s = 0; if (p.y > this.w.houses[r].top - 1) return 0;
    if (D[o + 7] > 0) for (let i = 0; i < D[o + 6]; i++) { const q = o + (3 + i) * 4; s += Math.abs(D[q + 3]) / (0.7 + (D[q] - p.x) ** 2 + (D[q + 1] - p.y - 1.4) ** 2 + (D[q + 2] - p.z) ** 2); }
    return s * 1.5;
  }
  update(dt, g) {
    // who is near enough for his shadow to be seen
    const c = g.camera.position, L = []; for (const a of g.mate && g.mate.on ? [...g.actors, g.mate] : g.actors) { if (!a.model.root.visible || a.riding) continue; const d = (a.pos.x - c.x) ** 2 + (a.pos.z - c.z) ** 2 + 4 * Math.max(0, Math.abs(a.pos.y + 1.5 - c.y) - 1.5) ** 2; if (d < 260) /* (his own floor before the ones over and under it) */ L.push([d, a]); } L.sort((a, b) => a[0] - b[0]);
    const inR = L.filter(([, a]) => this.find(a.pos) >= 0).slice(0, PEOPLE); inR.forEach(([, a], i) => roomU.uFolk.value[i].set(a.pos.x, a.pos.y, a.pos.z, !a.alive || a.prone ? 0.35 : a.crouch ? 1.2 : 1.72)); roomU.uFolkN.value = inR.length;
    if ((this.t -= dt) > 0) return; this.t = 0.2; let ch = false;
    for (const e of this.lamps) if (this.burn(e)) ch = true;
    this.w.houses.forEach((h, r) => { const k = (r * W + 1) * 4 + 3, v = h.poi && h.poi.power === false ? 0 : 1; if (this.data[k] !== v) { this.data[k] = v; ch = true; } });
    if (ch) this.tex.needsUpdate = true;
  }
}
