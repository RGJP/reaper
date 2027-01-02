// A head shot with the MK14, seen from the round itself: the view leaves his eye with it, rides behind it all the way, lets it go ahead over
// the last few metres, sees it strike, and comes back along the line of fire to where it began. That line is clear, as the round has just flown
// it, so the way back never goes through a wall. Nothing about the shot is made up: it is the round that was fired, on its own path, and the
// whole world is slowed by as much as the round is.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';
import { headAhead, headOf } from './weapons.js';
import { buzz } from './haptics.js';

const F = {
  least: 12,            // metres: nearer than that there is no flight to see
  time: 1.35, per: 1 / 210, most: 2.7, // seconds it takes to get there, and more for the distance
  creep: 11,            // metres a second it seems to go at, leaving and arriving; between the two it makes up the distance
  into: 0.18, see: 0.5, back: 0.62, // seconds from his eye to the round; on the man once he is hit; and home again
  skip: 0.35,           // the trigger pulled again after this long: on with it
  near: 9,              // metres from the man at which the view begins to hold back
};
const UP = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const tan = (fov) => Math.tan(fov * Math.PI / 360), fovOf = (t) => Math.atan(t) * 360 / Math.PI;

// A 7.62 x 51 NATO ball as it is once it has been fired, the case left behind: drawn after a photograph of ones dug up, its outline measured off it
// (27.4 mm long, 7.8 across). A tapered tail with a hollow in the end, the groove the case was crimped into, and across that the six shallow marks
// the rifling has pressed into it; then the long point. The metal is its copper jacket, still bright. Along -z, 1 long.
const TAIL = [[0, 0.022], [0.05, 0.022], [0.06, 0.014], [0.066, 0.005], [0.076, 0.001], [0.092, 0], [0.105, 0.004], [0.114, 0.014], [0.1195, 0.03], [0.1235, 0.06], [0.1275, 0.09], [0.1325, 0.12], [0.1368, 0.145], [0.1392, 0.165]];
const POINT = [[0.1405, 0.338], [0.1402, 0.367], [0.1392, 0.407], [0.1372, 0.446], [0.1346, 0.486], [0.1314, 0.525], [0.1274, 0.565], [0.1224, 0.605], [0.1164, 0.644], [0.1095, 0.684], [0.1018, 0.723], [0.0932, 0.763], [0.0836, 0.802], [0.0728, 0.842], [0.061, 0.881], [0.0482, 0.921], [0.0338, 0.96], [0.0222, 0.983], [0.0115, 0.996], [0, 1]];
const MARKS = 6, TWIST = 0.56, ROUND = 168; // (radians the rifling turns along its length)
function roundShape() {
  const line = TAIL.map((q) => q.slice()); for (let y = 0.18; y < 0.276; y += 0.008) line.push([0.1405, y]);
  line.push([0.1405, 0.279], [0.1372, 0.284], [0.1352, 0.292], [0.1348, 0.304], [0.1352, 0.316], [0.1372, 0.324], [0.1405, 0.33]);
  const c = new THREE.CatmullRomCurve3(POINT.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal'); for (const q of c.getPoints(76)) line.push([Math.max(0, q.x), q.y]);
  const g = new THREE.LatheGeometry(line.map(([r, y]) => new THREE.Vector2(r, y)), ROUND), P = g.attributes.position, U = g.attributes.uv, tint = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i), r = Math.hypot(P.getX(i), P.getZ(i)), a0 = Math.atan2(P.getZ(i), P.getX(i)), a = a0 - y * TWIST, u = ((a0 / (Math.PI * 2) * MARKS) % 1 + 1) % 1, mark = ease(0.34, 0.4, u) * (1 - ease(0.6, 0.66, u)) * ease(0.145, 0.165, y) * (1 - ease(0.405, 0.44, y)) * (r > 0.1375 ? 1 : 0), rim = (1 - Math.abs(mark * 2 - 1)), k = r * (1 - 0.022 * mark);
    P.setX(i, Math.cos(a) * k); P.setZ(i, Math.sin(a) * k); U.setY(i, y); // (wound round as the rifling is, so that each mark runs along its lines)
    const d = (y > 0.281 && y < 0.327 ? 0.62 : 1) * (1 - 0.45 * rim) * (r < 0.063 && y < 0.03 ? 0.4 : 1); tint[i * 3] = d * lerp(1, 0.9, mark); tint[i * 3 + 1] = d * lerp(1, 0.84, mark); tint[i * 3 + 2] = d * lerp(1, 0.78, mark);
  }
  g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  g.computeVertexNormals(); { const N = g.attributes.normal, n = line.length; for (let j = 0; j < n; j++) { const a = j, b = ROUND * n + j; _a.fromBufferAttribute(N, a).add(_b.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, _a.x, _a.y, _a.z); N.setXYZ(b, _a.x, _a.y, _a.z); } } // (no seam)
  g.translate(0, -0.5, 0); g.rotateX(-Math.PI / 2); return g;
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// Its jacket, polished copper: from the dark side of it through the brown to where the light lies on it, the colours taken off a photograph of a new one
const SHADES = [[0, 0x120d0b], [0.04, 0x3c2b25], [0.1, 0x67503f], [0.17, 0x957557], [0.27, 0xbf9e77], [0.42, 0xd8bd98], [0.66, 0xf2e2c8], [1, 0xfffaf0]].map(([at, c]) => [at, new THREE.Color(c)]);
function copper(L) { let i = 1; while (i < SHADES.length - 1 && SHADES[i][0] < L) i++; const [a, A] = SHADES[i - 1], [b, B] = SHADES[i], k = clamp((L - a) / (b - a), 0, 1); return [lerp(A.r, B.r, k), lerp(A.g, B.g, k), lerp(A.b, B.b, k)]; }
// Metal as the sky, the horizon and the ground would show in it, by which way a spot of it faces
function metal() {
  const n = 128, c = canvas(n, n), x = c.getContext('2d'), I = x.createImageData(n, n), put = (v) => 255 * clamp(v, 0, 1) ** (1 / 2.2);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n * 2 - 1, v = 1 - (j + 0.5) / n * 2, rr = Math.min(0.999, u * u + v * v), w = Math.sqrt(1 - rr), ry = 2 * w * v, rz = 2 * w * w - 1, rx = 2 * w * u;
    const sky = ease(-0.16, 0.22, ry), sun = Math.max(0, rx * 0.42 + ry * 0.74 + rz * 0.52), L = lerp(0.03 + 0.05 * ease(-0.3, -0.62, ry) * (1 - ease(-0.75, -0.95, ry)), 0.1 + 0.19 * ry, sky) + 0.26 * sun ** 7 + 0.6 * sun ** 46 + 0.1 * ease(0.5, 0.95, -rx) * ease(-0.6, 0.1, ry) + 0.1 * (1 - w) ** 3;
    const o = (j * n + i) * 4; const [R, G, B] = copper(L); I.data[o] = put(R); I.data[o + 1] = put(G); I.data[o + 2] = put(B); I.data[o + 3] = 255;
  }
  x.putImageData(I, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// What the barrel has done to its skin: blotches, pits, and fine scratches along it. (Its own dice: nothing else is thrown out by it)
function worn() {
  const W = 1024, H = 512, c = canvas(W, H), x = c.getContext('2d'); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#f0f0ee'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { const q = R(), px = R() * W, py = R() * H, r = 5 + 26 * R() * R(), g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, q < 0.55 ? 'rgba(90,80,76,0.06)' : 'rgba(255,253,246,0.1)'); g.addColorStop(1, 'rgba(128,128,128,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); }
  for (let i = 0; i < 900; i++) { const q = R(); x.fillStyle = q < 0.6 ? `rgba(40,40,42,${0.12 + 0.3 * R()})` : `rgba(255,255,250,${0.1 + 0.3 * R()})`; x.fillRect(R() * W, R() * H, 1 + R() * 2.2, 1 + R() * 1.6); }
  for (let i = 0; i < 420; i++) { const px = R() * W, py = R() * H, l = 8 + 60 * R(); x.strokeStyle = R() < 0.5 ? `rgba(50,50,52,${0.1 + 0.22 * R()})` : `rgba(255,255,250,${0.08 + 0.2 * R()})`; x.lineWidth = 0.6 + R() * 0.7; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (R() - 0.5) * 5, py + l); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// The air it goes through: thin wisps dragged round and back from the point, hardly there
const wake = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uLight: { value: 1 } },
  vertexShader: 'varying vec2 vP; varying float vF; void main() { vP = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); vF = 1.0 - abs(dot(n, normalize(v.xyz))); gl_Position = projectionMatrix * v; }',
  fragmentShader: `uniform float uT, uK, uLight; varying vec2 vP; varying float vF;
    void main() { float a = vP.x * 6.2832, s = vP.y; // (round it, and back along it)
      float w = sin(a * 3.0 + s * 9.0 - uT * 7.0 + 1.3 * sin(s * 5.0 - uT * 4.0)) * 0.5 + 0.5, z = sin(a * 5.0 - s * 14.0 + uT * 11.0 + 1.7 * sin(a * 2.0 + uT * 2.0)) * 0.5 + 0.5;
      float k = (pow(w, 7.0) * 0.8 + pow(z, 10.0) * 0.5 + 0.22 * pow(vF, 3.0)) * smoothstep(0.0, 0.1, s) * pow(1.0 - s, 1.6);
      gl_FragColor = vec4(vec3(0.8, 0.84, 0.88) * uLight, k * 0.2 * uK);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export class BulletTime {
  constructor(game) {
    this.g = game; this.on = null; this.rush = 0; this.after = 0; this.home = new THREE.Vector3(); this.pos = new THREE.Vector3(); this.turn = new THREE.Quaternion(); this.fov = 60;
    const b = (this.round = new THREE.Group()); b.scale.setScalar(1e-5); this.fresh = 20; /* (there from the start, too small to be seen, until it has been drawn: the first time takes a third of a second) */ this.metal = new THREE.MeshMatcapMaterial({ matcap: metal(), vertexColors: true }); this.metal.map = worn(); this.metal.bumpMap = this.metal.map; this.metal.bumpScale = 0.12; this.body = new THREE.Mesh(roundShape(), this.metal);
    const cone = new THREE.CylinderGeometry(0.4, 0.05, 2.1, 40, 20, true); cone.translate(0, -1.05, 0); cone.scale(1, -1, 1); cone.rotateX(Math.PI / 2); cone.translate(0, 0, -0.62); { const U = cone.attributes.uv, P = cone.attributes.position; for (let i = 0; i < U.count; i++) U.setY(i, clamp((P.getZ(i) + 0.62) / 2.1, 0, 1)); } cone.computeVertexNormals();
    this.air = new THREE.Mesh(cone, wake()); this.air.renderOrder = 70; for (const m of [this.body, this.air]) { m.frustumCulled = false; b.add(m); } game.scene.add(b);
  }
  // He is about to fire. Is that one for the head of a man, and far enough to be worth seeing?
  judge(pl, from, dir, item) {
    const g = this.g; if (this.off || this.on || item.id !== 'sniper' || !pl.isPlayer || !pl.fp || pl.adsT < 0.6 || !pl.alive || pl.mode !== 'ground' || pl.riding || pl.under || pl.chute || g.state !== 'play' || g.recon.drone.on) return null;
    const h = headAhead(g, pl, from, dir, item); return h && h.dist >= F.least ? h : null;
  }
  // r: the round, just out of the barrel and not yet moved. h: where it is going (headAhead)
  begin(r, h) {
    const g = this.g, c = g.camera, d = h.dist, time = Math.min(F.most, F.time + d * F.per), P = g.physics;
    const o = (this.on = { r, b: h.b, flight: h.t, time, d, t: 0, flown: 0, phase: 'fly', dir: r.vel.clone().normalize(), goal: new THREE.Vector3(), off: new THREE.Vector3(), seen: new THREE.Vector3(), man: new THREE.Vector3(), side: 1, wide: 1, spin: Math.random() * 6, slow: clamp(F.creep * time / d, 0.06, 0.6), last: r.pos.clone(), hurry: 1 });
    this.aimAt(o, h.t); o.right = new THREE.Vector3().crossVectors(o.dir, UP).normalize();
    // which side of it there is room on, where it ends
    for (const s of [1, -1, 0]) { o.side = s || 1; o.wide = s ? 1 : 0.25; this.stand(o, o.man.copy(o.goal).add(o.off), 1, _a); _b.copy(o.man).addScaledVector(o.dir, -0.35); _c.copy(_a).sub(_b); const l = _c.length(); if (!s || !P.raycast(_b, _c.divideScalar(l), l + 0.25)) break; }
    this.keep(); g.audio.slowed(true); g.audio.whiz(time); document.documentElement.classList.add('film'); this.metal.color.setScalar(1); buzz([20, 30, 20], { pri: 2 });
  }
  // The round goes for where a man's head is reckoned to be; what is seen of it, a little aside by the end, for where he really holds it (`off`)
  aimAt(o, left) { o.goal.set(o.b.pos.x, o.b.headAt, o.b.pos.z); if (o.b.alive) headOf(o.b, o.off).sub(o.goal); if (o.b.mode === 'ground' && o.b.vel) o.goal.addScaledVector(o.b.vel, left); return o.goal; }
  mark(p) { const o = this.on; if (o) p.add(o.off); }
  keep() { const c = this.g.camera; this.pos.copy(c.position); this.turn.copy(c.quaternion); this.fov = c.fov; }
  // where the view is for a round at p; e: how far it has held back
  stand(o, p, e, to) { return to.copy(p).addScaledVector(o.dir, -lerp(0.27, 1.75, e)).addScaledVector(o.right, lerp(0.31, 0.5, e) * o.side * o.wide).addScaledVector(UP, lerp(0.075, 0.1, e)); }

  // How much of dt goes by for the world
  tick(dt) {
    const o = this.on, g = this.g, pl = g.player, c = g.camera; c.fov = this.fov; c.updateProjectionMatrix(); // (his own view goes on from where it was)
    if (!pl.alive || g.state !== 'play' || g.recon.drone.on) { this.stop(); return dt; }
    o.t += dt; let k = 1;
    if (o.phase === 'fly') {
      if (o.t > F.skip && g.input.mPressed.l) o.hurry = 5;
      o.u = Math.min(1, (o.u || 0) + dt * o.hurry / o.time); const u = o.u, s = o.flight * lerp(u * u * (3 - 2 * u), u, o.slow); let w = s - o.flown; if (u >= 1) w = Math.max(w, dt * 0.02);
      o.flown += w; k = w / dt;
      // the man may have taken another step: a hair this way or that, all the way, and it is still his head
      const r = o.r, left = o.flight - o.flown + w; this.aimAt(o, Math.max(0, left)); if (left > 1e-4) { const v = _a.subVectors(o.goal, r.pos).divideScalar(left); v.y += 4.905 * left; r.vel.copy(v); } o.dir.copy(r.vel).normalize();
    } else if (o.phase === 'see') { if (o.t > 0.12 && g.input.mPressed.l) o.t = F.see; k = lerp(0.07, 0.4, ease(0, F.see, o.t)); }
    else k = lerp(0.4, 1, ease(0, F.back * 0.7, o.t));
    return dt * (g.reflex.k = clamp(k, 0.0005, 1));
  }
  // what he does with his hands meanwhile: nothing, and he goes on aiming
  hands(input) {
    const o = this.on; if (!o) return input; const q = this.idle || (this.idle = Object.create(input, { keys: { value: new Set() }, pressed: { value: new Set() }, padKeys: { value: new Set() }, mouse: { value: { l: false, r: true, m: false } }, mPressed: { value: { l: false, r: false } }, dx: { value: 0, writable: true }, dy: { value: 0, writable: true }, wheel: { value: 0, writable: true }, mx: { value: 0, writable: true }, my: { value: 0, writable: true } }));
    q.mouse.r = o.phase !== 'back' || input.mouse.r; if (o.phase === 'back') { q.dx = input.dx; q.dy = input.dy; } else q.dx = q.dy = 0; q.mouse.l = q.mPressed.l = q.mPressed.r = false; return q;
  }
  // The view, once his own has been worked out
  frame(dt) {
    const o = this.on; if (this.after > 0) this.after -= dt; if (!o) { this.rush = 0; if (this.fresh && this.g.frameN !== this.seenAt) { this.seenAt = this.g.frameN; if (!--this.fresh) this.round.visible = false; } return; } this.fresh = 0; this.keep();
    const g = this.g, c = g.camera, r = o.r;
    if (o.phase === 'fly' && (r.done || o.t > o.time + 0.6)) this.struck(o);
    if (o.phase === 'see' && o.t >= F.see) { o.phase = 'back'; o.t = 0; o.from = { pos: c.position.clone().copy(o.pos), turn: o.turn.clone(), h: tan(o.fov), d: o.pos.distanceTo(o.goal) }; if (!g.reflex.on) g.audio.slowed(false); }
    if (o.phase === 'fly') {
      const left = r.pos.distanceTo(o.goal), p = o.seen.copy(r.pos).addScaledVector(o.off, ease(Math.min(40, o.d * 0.6), 2, left)), e = ease(F.near, 0.8, left), size = lerp(0.215, 0.1, e), i = ease(0, F.into, o.t);
      this.stand(o, p, e, _a); _a.y = Math.max(_a.y, g.world.heightAt(_a.x, _a.z) + 0.16);
      _b.copy(o.man.copy(o.goal).add(o.off)).sub(_a).normalize(); _c.copy(o.dir).lerp(_b, ease(0, 1, e) * 0.85).normalize(); _b.copy(p).sub(_a).normalize(); _c.lerp(_b, 0.62 * (1 - ease(Math.min(34, o.d * 0.5), 2.5, left))).normalize(); /* (turned a little to the round: the man is beyond it, on the other side of the picture) */ _q.setFromRotationMatrix(_m.lookAt(_b.set(0, 0, 0), _c, UP));
      c.position.lerpVectors(this.pos, _a, i); c.quaternion.copy(this.turn).slerp(_q, i); c.fov = lerp(this.fov, lerp(48, 38, e), i);
      const B = this.round; B.visible = o.t > 0.05; B.position.copy(p); B.quaternion.setFromUnitVectors(_b.set(0, 0, -1), o.dir); B.scale.setScalar(size); o.spin += dt * 9 * o.hurry; this.body.rotation.z = -o.spin; this.body.updateMatrix();
      const light = lerp(0.1, 1, g.effects.light ?? 1); this.metal.color.setScalar(light); const U = this.air.material.uniforms; U.uT.value += dt * 0.55; U.uK.value = ease(0.15, 0.5, o.t) * (1 - 0.5 * e); U.uLight.value = light;
      this.rush = i * lerp(1, 0.25, e); _a.copy(p).applyMatrix4(c.matrixWorldInverse.copy(c.matrixWorld.compose(c.position, c.quaternion, c.scale)).invert()); { const h = tan(c.fov) * -_a.z; this.keepX = 0.5 + _a.x / (2 * h * c.aspect); this.keepY = 0.5 + _a.y / (2 * h); this.keepR = size * 0.62 / (2 * h); } // (the round itself stays sharp)
    } else if (o.phase === 'see') {
      const s = o.t / F.see; c.position.copy(o.hold).addScaledVector(o.dir, 0.1 * (1 - (1 - s) ** 2)); if (o.r.res.actor) { headOf(o.b, _a).lerp(o.goal, 0.55).sub(c.position).normalize(); _q.setFromRotationMatrix(_m.lookAt(_b.set(0, 0, 0), _a, UP)); c.quaternion.copy(o.turn0.slerp(_q, 1 - Math.exp(-3.5 * dt))); } else c.quaternion.copy(o.turn0); c.fov = o.fov0; this.rush = 0.25 * (1 - s); this.keepR = 0;
    } else {
      // back from the man along the line of fire, by as large a share of the way each moment, the picture as wide at the end as his own
      const A = o.from, e = ease(0, 1, o.t / F.back), D = Math.max(1, this.pos.distanceTo(o.goal)), d = Math.exp(lerp(Math.log(A.d), Math.log(D), e)), i = ease(0, 0.55, e);
      _a.copy(A.pos).sub(o.goal).normalize(); _b.copy(this.pos).sub(o.goal).normalize(); _a.lerp(_b, i).normalize(); c.position.copy(o.goal).addScaledVector(_a, d); if (e < 1) c.position.y = Math.max(c.position.y, Math.min(this.pos.y, g.world.heightAt(c.position.x, c.position.z) + 0.3)); c.quaternion.copy(A.turn).slerp(this.turn, i);
      c.fov = fovOf(Math.exp(lerp(Math.log(A.d * A.h), Math.log(D * tan(this.fov)), e)) / d); this.rush = 0.8 * Math.sin(Math.PI * Math.min(1, o.t / F.back));
      if (o.t > F.back * 0.5) document.documentElement.classList.remove('film');
      if (o.t >= F.back) { this.stop(); return; }
    }
    c.updateProjectionMatrix(); c.updateMatrixWorld(); (o.pos || (o.pos = new THREE.Vector3())).copy(c.position); (o.turn || (o.turn = new THREE.Quaternion())).copy(c.quaternion); o.fov = c.fov;
  }
  struck(o) {
    const g = this.g, res = o.r.res; o.phase = 'see'; o.t = 0; this.round.visible = false; o.hold = o.pos.clone(); o.turn0 = o.turn.clone(); o.fov0 = o.fov; if (res.actor) { o.goal.copy(res.point); g.player.damageDealt += res.total; g.hud.hitmarker(res.head, res.killed); } else o.goal.copy(o.r.pos);
    g.audio.thud(); buzz(55, { pri: 2 });
  }
  stop() {
    const o = this.on, c = this.g.camera; if (!o) return; this.on = null; this.after = 0.8; this.rush = 0; this.round.visible = false; document.documentElement.classList.remove('film'); if (o.phase !== 'back' && !this.g.reflex.on) this.g.audio.slowed(false);
    c.position.copy(this.pos); c.quaternion.copy(this.turn); c.fov = this.fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  // His rifle is out of the picture while he is away from it, and comes up into it at the end: 1 down, 0 in place
  get down() { const o = this.on; return !o ? 0 : o.phase !== 'back' ? 1 : 1 - ease(F.back * 0.62, F.back, o.t); }
  // round what the sun's shadows are to be drawn finely: him, and from half way on the man
  get focus() { const o = this.on; return o && (o.phase === 'see' || o.phase === 'fly' && o.u > 0.4) ? o.goal : this.g.player.pos; }
  get away() { return !!this.on || this.after > 0; }
}
