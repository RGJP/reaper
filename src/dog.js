// The dog himself: a Belgian Malinois in a harness, modelled by scripts/blender/dog.py and coloured, boned and packed by dogbake.py there
// (public/surf/dog.bin, dog.webp). Here he is put together and moved: four gaits by speed, with every paw set on the ground and staying
// where it was put, a back that bends at the gallop, sitting, lying down, barking. What he does, and why, is in k9.js.
import * as THREE from 'three';
import { HEAT } from './body.js';
import { fetchRaw, file } from './files.js';
import { fetchNative, native } from './surface.js';
import { lodded, withLods } from './lod.js';
import { roomLit } from './merge.js';
import { clamp, damp, lerp } from './util.js';

const made = {}; // dog, wolf -> { geo, mat, bones }
export async function loadDog(base = './', name = 'dog') { // (the wolf has the dog's bones and its own skin: dogbake.py with WOLF=1; what it does is in wolf.js)
  try {
    const buf = await new Response(new Response(await fetchRaw(file(base, `surf/${name}.bin`))).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), L = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, L)));
    let o = 4 + L; const take = (T, n) => { const a = new T(buf, o, n); o += a.byteLength; return a; }, q = take(Uint16Array, h.nv * 4), uv = take(Uint16Array, h.nv * 2), nor = take(Int8Array, h.nv * 4), si = take(Uint8Array, h.nv * 4), sw = take(Uint8Array, h.nv * 4), ix = take(Uint16Array, h.ni);
    const pos = new Float32Array(h.nv * 3), seam = new Float32Array(h.nv), bare = new Uint8Array(h.nv), nf = new Float32Array(h.nv * 3);
    for (let i = 0; i < h.nv; i++) { for (let j = 0; j < 3; j++) { pos[i * 3 + j] = h.lo[j] + q[i * 4 + j] * h.size / 65535; nf[i * 3 + j] = nor[i * 4 + j] / 127; } bare[i] = q[i * 4 + 3] ? 255 : 0; seam[i] = uv[i * 2] + uv[i * 2 + 1] / 65536; }
    const g = new THREE.BufferGeometry(), set = (k, a, s, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, s, norm));
    set('position', pos, 3); set('normal', nf, 3); set('lay', seam, 1); g.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1)); g.userData.loose = 0.005;
    withLods(g, [0.0012, 0.002, 0.0032, 0.005, 0.008, 0.013, 0.022, 0.045], true); g.deleteAttribute('lay'); set('uv', uv.slice(), 2, true); set('skinIndex', si.slice(), 4); set('skinWeight', sw.slice(), 4, true); set('bare', bare, 1, true);
    let t; if (native()) try { t = new THREE.CompressedTexture(await fetchNative(file(base, `surf/${name}.astc`), 2048, 2048, 1, 6), 2048, 2048, THREE.RGBA_ASTC_6x6_Format); t.onUpdate = () => { for (const p of t.mipmaps) p.data = null; t.onUpdate = null; }; } catch { t = null; }
    if (!t) { const im = await createImageBitmap(new Blob([await fetchRaw(file(base, `surf/${name}.webp`))], { type: 'image/webp' }), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); t = new THREE.Texture(im); t.flipY = false; t.generateMipmaps = true; }
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    made[name] = { geo: g, mat: coat(t), bones: h.bones }; return true;
  } catch (e) { console.warn(name, e); return false; } // (without it there is no dog, and the game goes on)
}
export const hasDog = (name = 'dog') => !!made[name];
function coat(map) {
  const m = new THREE.MeshLambertMaterial({ map });
  m.onBeforeCompile = (sh) => { // (through the thermal sight: he is warm, his harness is not)
    sh.uniforms.uHeat = HEAT; sh.vertexShader = 'attribute float bare; varying float vBare;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBare = bare;');
    sh.fragmentShader = 'varying float vBare; uniform float uHeat;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, LENS(vec3(mix(0.42, 0.92, vBare) * (0.93 + 0.07 * vNormal.z))), uHeat);');
  };
  return roomLit(m);
}

// ---------------- how he moves ----------------
// Feet, in this order: left hind, right hind, left fore, right fore. `off`: when each comes down in a stride; `duty`: how much of it is
// spent on the ground (0.42 at the trot, measured on Malinois); `lift`: how high a paw is carried; `long`: metres to a stride at speed v.
const WALK = { off: [0, 0.5, 0.25, 0.75], duty: [0.62, 0.62], lift: [0.055, 0.06], long: (v) => 0.42 + 0.30 * v };
const JOG = { off: [0, 0.5, 0.5, 0], duty: [0.54, 0.54], lift: [0.05, 0.09], long: (v) => 0.42 + 0.36 * v }; // the easy pace beside a man
// Walking and trotting, read off a film of a Malinois frame by frame, in equal steps through the swing (then the stance). Z: how far back the paw is, 1 where it
// leaves the ground, 0 where it comes down (he reaches past that and draws it back); Y: its height, 1 the highest; M: the tip of the foot below wrist or hock
const FORE = { Z: [1, 0.92, 0.81, 0.68, 0.52, 0.33, 0.13, 0.01, -0.05, -0.045, 0], Y: [0, 0.62, 0.97, 1, 0.88, 0.72, 0.58, 0.48, 0.44, 0.27, 0], M: [-0.75, -1.3, -1.65, -1.65, -1.25, -0.6, -0.05, 0.3, 0.42, 0.42, 0.35], on: [0.35, 0.15, 0, -0.18, -0.75] };
const HIND = { Z: [1, 0.97, 0.87, 0.75, 0.59, 0.42, 0.25, 0.10, 0, -0.04, 0], Y: [0, 0.6, 0.95, 1, 0.82, 0.62, 0.52, 0.48, 0.44, 0.27, 0], M: [-0.6, -0.55, -0.35, -0.1, 0.15, 0.35, 0.48, 0.56, 0.58, 0.55, 0.48], on: [0.48, 0.30, 0.10, -0.12, -0.6] };
const key = (T, k) => { const n = T.length - 1, x = clamp(k, 0, 1) * n, i = Math.min(n - 1, x | 0), f = x - i, b = T[i], c = T[i + 1], a = i ? T[i - 1] : 2 * b - c, d = i < n - 1 ? T[i + 2] : 2 * c - b; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
const TROT = { off: [0, 0.5, 0.5, 0], duty: [0.42, 0.42], lift: [0.085, 0.095], long: (v) => 0.55 + 0.21 * v };
const RUN = { off: [0.03, 0.14, 0.60, 0.48], duty: [0.25, 0.22], lift: [0.13, 0.12], long: (v) => 1.15 + 0.14 * v };
const PI2 = Math.PI * 2, frac = (x) => x - Math.floor(x), ease = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), ang = (y, z) => Math.atan2(z, y);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class DogModel {
  constructor(scene, name = 'dog') {
    const { geo, mat, bones } = made[name]; this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.body = new THREE.Group(); this.root.add(this.body);
    this.b = {}; this.rest = {}; const list = bones.map(([n, up, x, y, z]) => { const b = new THREE.Bone(); b.name = n; this.b[n] = b; this.rest[n] = [x, y, z]; const p = up ? this.rest[up] : [0, 0, 0]; b.position.set(x - p[0], y - p[1], z - p[2]); (up ? this.b[up] : this.body).add(b); return b; });
    this.root.updateMatrixWorld(true); this.skin = lodded(new THREE.SkinnedMesh(geo, mat)); this.skin.castShadow = this.skin.receiveShadow = true; this.root.add(this.skin); this.skin.bind(new THREE.Skeleton(list), new THREE.Matrix4());
    this.skin.frustumCulled = true; geo.computeBoundingSphere(); this.skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.42, 0), 1.0); this.skin.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -0.6, -1), new THREE.Vector3(1, 1.4, 1));
    // the legs, measured once from the model: lengths and lie of each piece, in the plane he walks in
    const seg = (a, b) => { const p = this.rest[a], q = this.rest[b], y = q[1] - p[1], z = q[2] - p[2]; return { l: Math.hypot(y, z), a: ang(y, z) }; };
    this.legs = ['L', 'R'].map((s) => ({ s, hind: true, up: 'pelvis', top: this.rest['fe' + s], toe: this.rest['th' + s], A: seg('fe' + s, 'ti' + s), B: seg('ti' + s, 'me' + s), C: seg('me' + s, 'th' + s), n: ['fe' + s, 'ti' + s, 'me' + s, 'th' + s] }))
      .concat(['L', 'R'].map((s) => ({ s, up: 'chest', top: this.rest['hu' + s], blade: this.rest['sc' + s], S: seg('sc' + s, 'hu' + s), toe: this.rest['tf' + s], A: seg('hu' + s, 'fo' + s), B: seg('fo' + s, 'ca' + s), C: seg('ca' + s, 'tf' + s), n: ['hu' + s, 'fo' + s, 'ca' + s, 'tf' + s] })));
    this.phase = 0; this.gait = { off: WALK.off.slice(), duty: WALK.duty.slice(), lift: WALK.lift.slice(), long: 0.6 }; this.go = 0; this.run = 0; this.sit = this.down = this.low = 0; this.g = [0, 0, 0, 0]; this.jaw = 0; this.barkT = 9; this.t = Math.random() * 50;
    this.neck = { yaw: 0, up: 0 }; this.tail = { yaw: 0, up: 0, v: 0, u: 0 }; this.ears = 0; this.earT = 2; this.bend = 0; this.pitch = 0; this.leap = 0; this.lunge = 0; this.steps = 0;
    scene.add(this.root);
  }
  bark() { this.barkT = 0; }
  // s: { v: metres a second along the way he faces, turn: radians a second, sit, down, low: 0 or 1, look: [yaw, pitch] of his head from his
  // body, mood: 'easy' | 'work' | 'angry', air: 0..1 through a leap or -1, ground(x, z): how high the ground is there }
  update(dt, s) {
    const B = this.b, t = (this.t += dt), v = Math.abs(s.v), back = s.v < -0.05; if (!(dt > 0)) return; this.dt = dt;
    const K = (k, w, l = 6) => (this[k] = damp(this[k], w, l, dt));
    const angry = s.mood === 'angry', still = v < 0.12 && Math.abs(s.turn) < 0.5; K('go', still ? 0 : 1, still ? 7 : 12); K('sit', s.sit && still ? 1 : 0, s.sit ? 4 : 7); K('down', s.down && still ? 1 : 0, s.down ? 3.5 : 6.5); K('low', s.low, 5); K('leap', s.air >= 0 ? 1 : 0, 16);
    const sit = ease(0, 1, this.sit) * (1 - this.down), down = ease(0, 1, this.down), up = 1 - Math.max(sit, down);
    // ---- the stride ----
    const G = this.gait, W = v < 0.75 ? WALK : v < 2.1 ? JOG : v < 4.4 ? TROT : RUN, w = 1 - Math.exp(-7 * dt), pace = Math.max(v, Math.min(1.2, Math.abs(s.turn) * 0.32)); // (turning on the spot he steps round)
    for (let i = 0; i < 4; i++) G.off[i] = frac(G.off[i] + (frac(W.off[i] - G.off[i] + 0.5) - 0.5) * w); for (let i = 0; i < 2; i++) { G.duty[i] += ((W === RUN ? W.duty[i] : Math.min(W.duty[i], 0.43 / W.long(pace))) - G.duty[i]) * w; // (a paw stays down for no more ground than the leg can cover)
      G.lift[i] += (W.lift[i] - G.lift[i]) * w; }
    G.long += (W.long(pace) - G.long) * w; const was = this.phase; this.phase = frac(this.phase + (back ? -1 : 1) * pace / G.long * dt); this.run = damp(this.run, W === RUN ? 1 : 0, 7, dt); this.steps = Math.floor(was * 2) !== Math.floor(this.phase * 2) && !still ? 1 : 0;
    const ph = this.phase, run = this.run * this.go * (1 - this.leap), trot = this.go * (1 - this.run) * ease(1.2, 2, v), A = this.leap * Math.sin(PI2 * 0.5 * clamp(s.air, 0, 1));
    // ---- his back ---- (bend: 1 gathered, his hind feet reaching forward under him; -1 stretched out)
    const wave = Math.cos(PI2 * (ph - 0.94)); this.bend = run * wave * 0.9 + this.leap * (s.air < 0.5 ? -0.8 : 0.5);
    const breath = Math.sin(t * (angry || v > 2 ? 11 : 6)) * (v > 2 ? 0.4 : 1), bob = trot * -0.011 * Math.cos(PI2 * 2 * (ph - 0.21)) + run * 0.030 * Math.cos(PI2 * (ph - 0.42)) - this.go * (1 - trot - run) * 0.004;
    const low = this.low * up, crouchY = -0.07 * (this.bite || 0) * (1 - this.leap) -0.075 * low - 0.20 * this.lunge * 0.2 - (0.004 + 0.018 * this.run) * this.go * up - 0.012 * run, rock = run * 0.085 * Math.sin(PI2 * (ph - 0.30)) + this.leap * (0.30 - 0.75 * clamp(s.air, 0, 1));
    // the lie of the land under his fore and hind feet
    const L = this.legs, yaw = this.root.rotation.y, sy = Math.sin(yaw), cy = Math.cos(yaw), at = this.root.position, gnd = (x, z) => (s.ground ? clamp(s.ground(at.x + x * cy + z * sy, at.z - x * sy + z * cy) - at.y, -0.45, 0.45) : 0);
    // sitting: his rump goes down and his chest stays up; lying: all of him goes down
    this.body.position.set(0, crouchY + bob * up, 0); this.body.rotation.set(0, 0, 0); let hy = crouchY + bob;
    const gf = (this.g[2] + this.g[3]) / 2, gh = (this.g[0] + this.g[1]) / 2, slope = Math.atan2(gf - gh, 0.48); this.pitch = damp(this.pitch, slope, 12, dt);
    this.bite = damp(this.bite || 0, s.bite ? 1 : 0, 9, dt); this.reach = s.nod !== undefined ? damp(this.reach || 0, s.nod, 30, dt) : s.bite ? clamp((this.reach || 0) + clamp(this.mouth(_w).y - s.bite, -0.35, 0.35) * Math.min(0.9, 60 * dt), -0.4, 1.7) : damp(this.reach || 0, 0, 7, dt); // (his neck goes down, or up, until his teeth are where they should be)
    const tip = (s.rear || 0) - 0.16 * this.bite * (1 - this.leap) + sit * 0.70 + rock + this.pitch * 0.85 - this.lunge * 0.10; // (nose up is positive)
    // turned about a point low down between his shoulders for sitting, about his middle for the rest
    const py = lerp(0.50, 0.44, sit), pz = lerp(0, -0.10, sit); this.body.rotation.x = tip; this.body.position.set(0, py - (py * Math.cos(tip) - pz * Math.sin(tip)) + hy - 0.045 * sit - 0.285 * down + (gf + gh) / 2 * 1, pz - (py * Math.sin(tip) + pz * Math.cos(tip)) - 0.05 * this.lunge + 0.02 * low);
    const lean = clamp(s.turn * v * 0.028, -0.22, 0.22); this.roll = damp(this.roll || 0, lean, 8, dt); this.body.rotation.z = this.roll; const sway = trot * 0.02 * Math.sin(PI2 * ph) + this.go * (1 - trot - run) * 0.05 * Math.sin(PI2 * ph), curl = clamp(s.turn * 0.09, -0.3, 0.3); this.curl = damp(this.curl || 0, curl, 7, dt);
    B.loin.rotation.set(-0.04 * this.bend, 0, 0); B.pelvis.rotation.set(0.34 * this.bend + 0.16 * sit + 0.10 * down, -this.curl * 0.6 + sway, 0); B.chest.rotation.set(-0.17 * this.bend - 0.05 * sit + 0.012 * breath * (1 - this.go), this.curl * 0.6 - sway * 0.6, 0);
    // ---- neck and head ---- he carries it higher standing than running, and it stays level while his body rocks
    this.lunge = damp(this.lunge, s.lunge || 0, 14, dt); this.barkT += dt; const bk = this.barkT < 0.34 ? Math.sin(Math.PI * Math.min(1, this.barkT / 0.26)) : 0, headDown = 0.12 * trot + 0.62 * run + 0.55 * low + 0.0 * this.go * (1 - trot - run) + 0.22 * this.lunge - 0.10 * sit + 0.12 * down;
    const N = this.neck, look = s.look || [0, 0]; N.yaw = damp(N.yaw, clamp(look[0], -1.35, 1.35), angry ? 10 : 5, dt); N.up = damp(N.up, clamp(look[1], -0.8, 0.7), 6, dt);
    const shk = (s.shake || 0) * Math.sin(t * 27), lift = -this.reach * 0.95 - headDown - tip * 0.75 * (1 - this.bite) + N.up * 0.35 + 0.05 * trot * Math.cos(PI2 * 2 * ph) - bk * 0.10; B.neck.rotation.set(lift * 0.55, N.yaw * 0.32 + shk * 0.16, 0); B.neck2.rotation.set(lift * 0.45, N.yaw * 0.34 + shk * 0.24, shk * 0.12); B.head.rotation.set(-0.20 + headDown * 0.80 - tip * 0.10 + N.up * 0.65 + bk * 0.34, N.yaw * 0.40 + shk * 0.22, clamp(N.yaw, -0.6, 0.6) * 0.12 + shk * 0.30);
    // mouth: panting at rest and running easily, shut when he works, wide for a bark
    const pant = s.mood === 'easy' ? 0.90 + 0.10 * Math.sin(t * 19) : 0; this.jaw = damp(this.jaw, pant, 5, dt); const shut = s.gape !== undefined && s.gape > 0 ? 0.34 - 0.44 * s.gape : 0.34 * (1 - this.jaw) * (1 - bk) - bk * 0.10; B.jaw.rotation.x = shut; const tg = clamp(this.jaw * (1 - bk), 0, 1); const tk = ease(0.02, 0.35, tg); B.tongue.scale.set(lerp(0.02, lerp(0.7, 1, tg), tk), lerp(0.02, lerp(0.7, 1, tg), tk), lerp(0.02, lerp(0.12, 1, tg), tk)); // (mouth shut: nothing of it shows) B.tongue.rotation.x = -0.05 * Math.sin(t * 19) * tg + 0.22 * (1 - tg);
    // ears: up and listening; laid back at the gallop and when he barks; a flick now and then
    if ((this.earT -= dt) < -0.16) this.earT = 1.5 + Math.random() * 5; const flick = this.earT < 0 ? Math.sin(-this.earT / 0.16 * Math.PI) : 0; this.ears = damp(this.ears, angry ? 0.55 : 0.75 * run, 8, dt); for (const [n, k] of [['earL', -1], ['earR', 1]]) B[n].rotation.set(this.ears * 0.85, 0, k * (0.10 * this.ears + (k > 0 ? 0.35 * flick : 0)));
    // tail: hangs, streams out behind him as he runs, stands up when he means it, wags when he is pleased; each part a little after the one before
    const T = this.tail, high = 0.25 * trot + 1.05 * run + (angry ? 0.85 : 0) - 0.15 * low + 0.10 * this.go, wag = (s.wag || 0) * Math.sin(t * 9) * 0.55 + (angry ? 0.10 * Math.sin(t * 13) : 0) - this.curl * 1.2; T.u += ((high - T.up) * 60 - T.u * 9) * dt; T.up += T.u * dt; T.v += ((wag - T.yaw) * 90 - T.v * 8) * dt; T.yaw += T.v * dt;
    const rump = tip + B.pelvis.rotation.x, lay = sit * 1.0 + down * 0.95, sab = this.go * (1 - this.run) * up; B.tail1.rotation.set(-0.30 * sab - T.up * 0.70 - rump * 0.55 * (1 - sit) - lay * 0.42 + 0.08 * run * Math.sin(PI2 * (ph - 0.2)), 0, T.yaw * 0.6); B.tail2.rotation.set(-0.26 * sab - T.up * 0.30 - lay * 0.40 + 0.10 * run * Math.sin(PI2 * (ph - 0.35)), T.yaw * 0.1, T.yaw * 0.5); B.tail3.rotation.set(-0.30 * sab - T.up * 0.05 - lay * 0.30 + 0.12 * run * Math.sin(PI2 * (ph - 0.5)), 0, T.yaw * 0.4 - T.v * 0.02); B.tail4.rotation.set(-0.25 * sab + 0.10 * T.up - lay * 0.15, 0, T.yaw * 0.3 - T.v * 0.03);
    // ---- the legs ----
    this.root.updateMatrixWorld(true); _m.copy(this.root.matrixWorld).invert();
    for (let i = 0; i < 4; i++) {
      const l = L[i], d = G.duty[l.hind ? 0 : 1], p = frac(ph - G.off[i]), reach = Math.min(G.long * d, l.hind ? 0.62 : 0.56) * (pace > 0 ? 1 : 0), side = l.s === 'L' ? -1 : 1, on = this.go;
      let z, y = 0, m; // z: how far back from where it stands at rest; m: how the foot (from wrist or hock to toes) is tipped
      const bias = l.hind ? -0.015 - 0.005 * run : -0.075 * Math.min(1, pace / 1.2);
      if (p < d) { const k = p / d; z = (k - 0.5) * reach; m = l.hind ? lerp(0.10, -0.55, ease(0.35, 1, k)) : lerp(0.12, -0.75, ease(0.45, 1, k)); }
      else { const k = (p - d) / (1 - d), e = k * k * (3 - 2 * k), h = Math.sin(Math.PI * Math.pow(k, l.hind ? 0.85 : 0.75)); z = lerp(0.5, -0.5, e) * reach - Math.sin(PI2 * k) * reach * 0.10 * 0; y = h * G.lift[l.hind ? 0 : 1]; m = l.hind ? lerp(-0.55, 0.10, ease(0.25, 0.95, k)) - 0.25 * h : lerp(-0.75, 0.12, ease(0.45, 0.98, k)) - 1.05 * Math.sin(Math.PI * clamp(k * 1.25, 0, 1)) * (0.6 + 0.4 * run); }
      if (run < 0.999) { const T = l.hind ? HIND : FORE, k = p < d ? p / d : (p - d) / (1 - d), sw = p >= d; z = lerp(sw ? (key(T.Z, k) - 0.5) * reach : z, z, run); y = lerp(sw ? Math.max(0, key(T.Y, k)) * G.lift[l.hind ? 0 : 1] : 0, y, run); m = lerp(key(sw ? T.M : T.on, k), m, run); }
      if (back) z = -z; const turnX = -side * 0 + (p < d ? 1 : -1) * clamp(s.turn * 0.02, -0.05, 0.05) * (l.hind ? 1 : -1);
      z = (z + bias) * on; y *= on; m *= on; let x = turnX * on;
      // sitting: hind feet flat under him up to the hock, wide; lying: forelegs stretched out in front, hind ones folded
      if (sit > 0.001 && l.hind) { z = lerp(z, -0.085, sit); m = lerp(m, 1.36, sit); x += side * 0.035 * sit; y += 0.0 * sit; } else if (sit > 0.001) { z = lerp(z, 0.045, sit); m = lerp(m, 0.05, sit); }
      if (down > 0.001) { if (l.hind) { z = lerp(z, -0.10, down); m = lerp(m, 1.42, down); x += side * 0.05 * down; } else { z = lerp(z, -0.17, down); m = lerp(m, 1.42, down); y += 0.004 * down; } }
      if (low > 0.001 && l.hind) z -= 0.02 * low;
      if (this.leap > 0.01) { const f = clamp(s.air, 0, 1), k = this.leap; if (l.hind) { z = lerp(z, lerp(0.34, -0.16, ease(0.25, 0.9, f)), k); y = lerp(y, 0.10 + 0.12 * A, k); m = lerp(m, lerp(-0.7, 0, f), k); } else { z = lerp(z, lerp(-0.05, -0.24, ease(0.1, 0.6, f)), k); y = lerp(y, 0.26 - 0.16 * f, k); m = lerp(m, lerp(-1.5, 0.05, ease(0.35, 0.85, f)), k); } }
      const tx = l.toe[0] + x, tz = l.toe[2] + z, g = this.leap > 0.5 ? 0 : gnd(tx, tz); this.g[i] = damp(this.g[i], g, 26, dt);
      this.leg(l, tx, l.toe[1] + y + this.g[i], tz, m, clamp(z / 0.3, -1, 1), Math.max(1 - on, p < d ? 1 : Math.max(ease(d + 0.10, d, p), ease(0.93, 1, p))));
    }
  }
  // One leg: the toes wanted at x, y, z (from his root), the foot tipped by m. Two bones reach for the wrist or the hock, the elbow behind, the knee in front.
  leg(l, x, y, z, m, swing, flat) {
    const B = this.b, P = B[l.up]; _v.set(x, y, z).applyMatrix4(this.root.matrixWorld); P.worldToLocal(_v); const r = this.rest[l.up]; let ty = _v.y + r[1], tz = _v.z + r[2]; const tx = _v.x + r[0];
    let tilt = this.body.rotation.x + (l.hind ? B.loin.rotation.x + B.pelvis.rotation.x : B.loin.rotation.x + B.chest.rotation.x), mm = m - tilt; // (how that part of his back is tipped)
    let hy = l.top[1], hz = l.top[2], sc = 0;
    if (!l.hind) { sc = clamp(-swing * 0.30 + (tilt > 0 ? tilt * 0.15 : 0), -0.42, 0.42) * -1; const a = l.S.a + sc; hy = l.blade[1] + Math.cos(a) * l.S.l; hz = l.blade[2] + Math.sin(a) * l.S.l; B['sc' + l.s].rotation.x = sc; }
    const m0 = mm, max = (l.A.l + l.B.l) * 0.997, min = Math.abs(l.A.l - l.B.l) + 0.03, far = max * 0.94, soft = max * 0.92; let cy, cz, dy, dz, d; const foot = (mk) => { const c = l.C.a + mk; cy = ty - Math.cos(c) * l.C.l; cz = tz - Math.sin(c) * l.C.l; dy = cy - hy; dz = cz - hz; return (d = Math.hypot(dy, dz)); };
    // further than the leg is long: he rises on his toes, as far as it takes, and the paw stays where it is
    if (foot(mm) > far) { let was = d; const w = foot(mm - 0.01) < was ? -0.1 : 0.1; for (let i = 0; i < 10; i++) { const now = foot(mm + w); if (now >= was) break; if (now <= far) { mm += w * (was - far) / (was - now); break; } mm += w; was = now; } } l.tip = damp(l.tip || 0, mm - m0, 32, this.dt); mm = m0 + l.tip; foot(mm);
    const q = d < soft ? Math.max(d, min) : soft + (max - soft) * (1 - Math.exp(-(d - soft) / (max - soft))); // (never quite straight, and never with a snap) l.want = d / max;
    const base = ang(dy, dz), in1 = Math.acos(clamp((l.A.l * l.A.l + q * q - l.B.l * l.B.l) / (2 * l.A.l * q), -1, 1)), a1 = base + (l.hind ? in1 : -in1); // (angles run from straight up over his tail to straight down: behind the line is less)
    const ky = hy + Math.cos(a1) * l.A.l, kz = hz + Math.sin(a1) * l.A.l, k = q / (d || 1), ey = hy + dy * k, ez = hz + dz * k, a2 = ang(ey - ky, ez - kz);
    const r1 = wrap(a1 - l.A.a) - sc, r2 = wrap(a2 - l.B.a) - r1 - sc, r3 = clamp(wrap(mm - r1 - r2 - sc), l.hind ? -1.2 : -1.95, l.hind ? 1.6 : 1.6); const side = Math.atan2(tx - l.toe[0], Math.max(0.2, hy - ty));
    B[l.n[0]].rotation.set(r1, 0, side); B[l.n[1]].rotation.set(wrap(r2), 0, 0); B[l.n[2]].rotation.set(r3, 0, -side * 0.6); const toe = clamp(-(m + mm - m0), -1.5, 1.05); B[l.n[3]].rotation.x = toe * lerp(l.hind ? 0.35 : 0, 1, m > 1 ? 1 : flat); // (flat on the ground; hanging loose in the air)
  }
  // where his teeth meet, in the world
  mouth(out) { const r = this.rest.head; this.b.head.updateWorldMatrix(true, false); return out.set(0, 0.688 - r[1], -0.545 - r[2]).applyMatrix4(this.b.head.matrixWorld); }
  drop() { this.root.removeFromParent(); }
}
