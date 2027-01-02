// The sun's shadows. Nearly all that casts one never moves: buildings, rocks, trees. Those are drawn into a map of their own. The sun
// does move, all the time, and a map is only ever right for one place of it; so there is always another on its way, drawn a few
// things a frame where nobody sees it, and the one that shows is dissolved into it little by little. The shadows creep round with the
// sun, never in steps, and no frame has a whole map to draw. (Three maps, side by side in one: the one that goes, the one that comes, the next.)
// What moves (men, vehicles) has a map to itself, drawn afresh every other frame. All of them are a little wider than the 100 m
// the shadows reach. The window that is looked through follows the player (main.js, the shadow in lights_fragment_begin).
import * as THREE from 'three';

export const STILL = 5; // render layer of what never moves (World.cull); trees throw theirs from layer 3 (World.plants)
export const WINDOW = 8 / 18; // half the window, in widths of the map
const HALF = 50, _x = new THREE.Vector3(), _y = new THREE.Vector3(), _c = new THREE.Vector3(), _v = new THREE.Vector3();
// for the shaders, beside what three.js hands them (shared.js): the map that goes and where in it things lie; how much of it is left, and which of the three it is
export const GOING = new Float32Array(20);

// A shadow map as slim as it can be: 16 bits of depth (6 mm steps, six of them inside the bias) and a token colour
// layer, where three.js would keep 32 and 32. That is a quarter of the memory to clear, write and read on every update.
export function slimMap(n, wide = 1) {
  const d = new THREE.DepthTexture(n * wide, n, THREE.UnsignedShortType), t = new THREE.WebGLRenderTarget(n * wide, n, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: d });
  d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return t;
}

// Beyond that window, out to FAR metres: a second map, coarse and wide, of all that never moves, so that a shadow is there long
// before one walks up to it. Over the last metres of the window the one gives way to the other (BLEND, a share of the window), and
// the wide one fades out at the end of its reach. It is drawn a few things a frame into a map that nobody sees yet, and shown
// when it is whole: walking never waits for it.
export const FAR = 220, BLEND = 0.8, WIDE = 290; // (FAR: no further than things are there in full, horizon.js)
const STEP = 45, BATCH = 14;
class WideShadow {
  constructor(renderer, light, world) {
    this.r = renderer; this.light = light; this.world = world; this.X = new THREE.Vector3(1, 0, 0); this.Y = new THREE.Vector3(0, 1, 0); this.dir = new THREE.Vector3(); this.at = new THREE.Vector3(1e9, 0, 0); this.job = null; this.seen = -1; this.size = 0; this.age = 0; this.trees = [];
    const b = (this.back = new THREE.DirectionalLight('#fff', 0)), c = b.shadow.camera; c.left = c.bottom = -WIDE; c.right = c.top = WIDE; c.near = 1; c.far = 1100; c.layers.set(STILL); c.layers.enable(3); c.updateProjectionMatrix();
    light.shadow.bias = -0.0003; light.shadow.normalBias = 0.3; light.shadow.radius = 1; light.shadow.autoUpdate = false; light.shadow.needsUpdate = false;
  }
  make(n) { this.size = n; for (const l of [this.back, this.light]) { const s = l.shadow; s.mapSize.set(n, n); if (s.map) { s.map.depthTexture.dispose(); s.map.dispose(); } s.map = slimMap(n); } this.job = null; this.at.set(1e9, 0, 0); }
  // what throws them: the island's pieces that reach into it, and every tree and bush
  list(at) {
    const W = this.world, L = [], R = WIDE * 1.15, near = (x, z, r) => (x - at.x) ** 2 + (z - at.z) ** 2 < (R + r) ** 2;
    for (const c of W.culled) if (c.obj.castShadow && !(c.cell && !c.cell.on) && !(c.maxDist && c.maxDist < 200) && near(c.x, c.z, c.r)) L.push(c.obj);
    if (!this.trees.length) for (const g of W.groves) if (g.shade.isMesh) { const m = new THREE.InstancedMesh(g.shade.geometry, g.shade.material, g.entries.length); m.castShadow = true; m.frustumCulled = false; m.layers.set(3); if (g.shade.customDepthMaterial) m.customDepthMaterial = g.shade.customDepthMaterial; this.trees.push({ m, g }); }
    for (const { m, g } of this.trees) { let n = 0; for (const e of g.entries) if (near(e.x, e.z, 0)) m.setMatrixAt(n++, e.m); m.count = n; if (!n) continue; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; L.push(m); }
    return L;
  }
  aim(focus, dir, n) {
    if (this.size !== n) this.make(n);
    const off = Math.hypot(focus.x - this.at.x, focus.y - this.at.y, focus.z - this.at.z), W = this.world, stir = W.stirred - W.passing; this.age++;
    if (!this.job && (off > STEP || dir.distanceToSquared(this.dir) > 7e-5 || (stir !== this.seen && this.age > 60)) || this.job && focus.distanceTo(this.job.at) > WIDE - FAR + 60) {
      const b = this.back, at = focus.clone(); b.target.position.copy(at); b.position.copy(at).addScaledVector(dir, 550); b.updateMatrixWorld(); b.target.updateMatrixWorld(); this.seen = stir; this.age = 0;
      this.job = { at, dir: dir.clone(), L: this.list(at), i: 0, now: off > WIDE - FAR + 60 }; // (now: he is suddenly somewhere else, or it is the first)
    }
    // where he is in the map that is shown: handed to the shaders as its shadow's `intensity` and `radius`
    const S = this.light.shadow; _c.copy(focus).applyMatrix4(S.matrix); S.intensity = _c.x; S.radius = _c.y;
  }
  // some more of it (from inside the shadow pass: draw is three.js's own)
  work(draw, M, only, camera) {
    const J = this.job; if (!J) return; const r = this.r, clear = r.clear;
    do {
      const l = J.L.slice(J.i, J.i + BATCH), was = l.map((o) => o.visible); for (const o of l) { o.visible = true; if (!o.parent) o.updateMatrixWorld(); }
      if (J.i) r.clear = () => {}; only.children = l; this.back.shadow.needsUpdate = true;
      try { draw.call(M, [this.back], only, camera); } finally { r.clear = clear; l.forEach((o, i) => { o.visible = was[i]; }); }
      J.i += BATCH;
    } while (J.now && J.i < J.L.length);
    if (J.i < J.L.length) return;
    const a = this.back.shadow, S = this.light.shadow, m = a.map; a.map = S.map; S.map = m; S.matrix.copy(a.matrix); this.at.copy(J.at); this.dir.copy(J.dir); this.job = null;
  }
}

const TILES = 3, NONE = [], PACE = 1, HASTE = 0.2; // seconds a map takes to be made, and to come: for the sun's own pace, and when something has just been blown up
export class SunShadow {
  // own: the second sun, that throws only the player's shadow; mine(): what throws it
  constructor(renderer, sun, world, own, mine, wide, move) { // wide: a third, for the wide map; move: a fourth, for what moves
    this.wide = new WideShadow(renderer, wide, world);
    this.r = renderer; this.sun = sun; this.own = own; this.move = move; this.world = world; this.want = 2048; this.size = 0; // want: texels across the 100 m
    this.now = this.was = this.job = null; this.k = 1; this.pace = PACE; this.seen = -1; this.since = 0; this.last = null; this.at = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.hook = new THREE.Vector3(1e9, 0, 0);
    const only = { visible: true, layers: { test: () => false }, children: [], traverse() {} };
    const back = (this.back = new THREE.DirectionalLight('#fff', 0)), c = back.shadow.camera, S = sun.shadow, m = move.shadow.camera;
    c.near = m.near = S.camera.near; c.far = m.far = S.camera.far; c.layers.set(STILL); c.layers.enable(3);
    m.layers.set(0); m.layers.enable(6); // (a shadow camera only uses its own layers when it has more than the default one)
    back.shadow._frameExtents.set(TILES, 1); move.shadow.autoUpdate = false; move.shadow.bias = S.bias; move.shadow.normalBias = S.normalBias;
    const M = renderer.shadowMap, draw = M.render;
    M.render = (lights, scene, camera) => {
      if (!lights.includes(own)) { draw.call(M, lights, scene, camera); return; }
      if (!M.autoUpdate && !M.needsUpdate) return;
      // the player's is looked for on the player, not all over the island
      only.children = mine().filter(Boolean); draw.call(M, [own], only, camera);
      this.wide.work(draw, M, only, camera); this.work(draw, M, only, scene, camera);
      if (!S.needsUpdate) return; S.needsUpdate = false; move.shadow.needsUpdate = true; draw.call(M, [move], scene, camera); this.spare(move.shadow.map);
    };
  }
  // (nobody reads the colour of a shadow map: a phone need not write it out)
  spare(map) { const r = this.r, gl = r.getContext(), t = r.getRenderTarget(); r.setRenderTarget(map); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]); r.setRenderTarget(t); }
  // All that never moves and reaches into the map, and how much work each is
  list(scene) {
    const s = this.back.shadow, L = []; s.updateMatrices(this.back); const f = s.getFrustum(0), layers = s.camera.layers; let sum = 0;
    const walk = (o) => {
      if (!o.visible) return;
      if (o.isMesh && o.castShadow && o.layers.test(layers) && (!o.frustumCulled || f.intersectsObject(o))) { const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) * (o.isInstancedMesh ? o.count : 1); sum += n + 6000; L.push({ o, sum }); }
      for (const q of o.children) walk(q);
    };
    walk(scene); return L;
  }
  // some more of the map that is on its way
  work(draw, M, only, scene, camera) {
    const J = this.job; if (!J || J.done) return; const r = this.r, clear = r.clear, s = this.back.shadow, map = this.sun.shadow.map, n = this.size;
    if (!J.L) { J.L = this.list(scene); J.i = 0; }
    const all = J.L.length ? J.L[J.L.length - 1].sum : 0, due = J.now ? all : all * Math.min(1, (J.t + 0.02) / (this.pace * 0.85)), some = [];
    while (J.i < J.L.length && (!some.length || J.L[J.i].sum <= due)) { const { o } = J.L[J.i++]; if (o.visible && o.parent) some.push(o); }
    if (some.length || !J.begun) {
      const kids = some.map((o) => o.children); for (const o of some) if (o.children.length) o.children = NONE;
      if (J.begun) r.clear = () => {}; J.begun = true; only.children = some; s.map = map; s._viewports[0].set(J.tile, 0, 1, 1); map.scissorTest = true; map.scissor.set(J.tile * n, 0, n, n); s.needsUpdate = true;
      try { draw.call(M, [this.back], only, camera); } finally { r.clear = clear; some.forEach((o, i) => { o.children = kids[i]; }); map.scissorTest = false; } this.spare(map);
    }
    if (J.i >= J.L.length) { J.matrix.copy(s.matrix); J.done = true; J.L = null; if (J.now) { this.show(J); this.k = 1; this.was = null; this.tell(); } }
  }
  show(J) { this.was = this.now; this.now = J; this.job = null; this.k = 0; }
  // Point it at a place. sec: a clock that runs while the game does
  // home: where the player is, when the view has left him for a moment (bullettime.js): the fine map is made over there bit by bit, and the wide one stays
  aim(focus, dir, sec, home = null) {
    const S = this.sun.shadow, n = this.want, px = 2 * HALF / n, rim = n / 16, N = n + rim * 2, W = this.world;
    if (this.size !== N) {
      this.size = N; const h = HALF + rim * px, slim = (q, wide) => { if (q.map) { q.map.depthTexture.dispose(); q.map.dispose(); } q.mapSize.set(N * wide, N); q.map = slimMap(N, wide); };
      slim(S, TILES); slim(this.move.shadow, 1); this.back.shadow.mapSize.set(N, N);
      for (const q of [this.back.shadow.camera, this.move.shadow.camera]) { q.left = q.bottom = -h; q.right = q.top = h; q.updateProjectionMatrix(); } this.now = this.was = this.job = null; S.needsUpdate = true;
    }
    this.wide.aim(home || focus, dir, 2048);
    const gone = this.last === null ? 0 : sec - this.last, dt = gone > 0 ? Math.min(gone, 0.1) : 1 / 60; this.last = sec; this.since += dt; // (a picture of the start screen: the clock stands still)
    _v.subVectors(focus, this.at).divideScalar(dt); this.at.copy(focus); if (_v.lengthSq() > 6400) this.vel.set(0, 0, 0); else this.vel.lerp(_v, 1 - Math.exp(-4 * dt));
    _x.set(0, 1, 0).cross(dir).normalize(); _y.crossVectors(dir, _x);
    for (const o of [this.sun.target, this.sun]) { o.position.copy(focus); if (o === this.sun) o.position.addScaledVector(dir, 150); o.updateMatrixWorld(); }
    // what moves: the window goes in whole texels, counted from a place nearby (from far off, they would stream past as the sun turns)
    if (this.hook.distanceToSquared(focus) > 3600) this.hook.copy(focus);
    if (S.needsUpdate) this.place(this.move, focus, dir, px, this.hook);
    // the next map
    const T = this.now, stir = W.stirred - W.passing, off = T ? Math.max(Math.abs(_c.subVectors(focus, T.at).dot(_x)), Math.abs(_c.dot(_y)), Math.abs(_c.dot(dir)) - 20) : 0, turn = T ? T.dir.distanceToSquared(dir) : 0;
    if (this.job) this.job.t += dt; if (this.k < 1) this.k = Math.min(1, this.k + dt / this.pace);
    if (T && home && off > 45 && turn <= 0.01) { if (!this.job || this.job.at.distanceTo(focus) > 45) { this.pace = HASTE; this.begin(focus, dir, px); } }
    else if (!T || off > 45 || turn > 0.01) { if (!this.job || !this.job.now) this.begin(focus, dir, px, true); }
    else if (stir !== this.seen && this.since > 0.5) { this.pace = HASTE; this.begin(focus, dir, px); }
    else if (!this.job && (turn > 1e-7 || off > rim * px * 0.7 || W.stirred !== T.all)) { this.pace = PACE; this.begin(focus, dir, px); }
    if (this.job && this.job.done && this.k >= 1) this.show(this.job);
    this.tell();
  }
  place(light, at, dir, px, from) {
    _c.subVectors(at, from); const x = _c.dot(_x), y = _c.dot(_y); light.target.position.copy(at).addScaledVector(_x, Math.round(x / px) * px - x).addScaledVector(_y, Math.round(y / px) * px - y);
    light.position.copy(light.target.position).addScaledVector(dir, 150); light.updateMatrixWorld(); light.target.updateMatrixWorld();
  }
  // now: all of it at once (he is suddenly somewhere else, or it is the first)
  begin(focus, dir, px, now = false) {
    const W = this.world, tile = [0, 1, 2].find((i) => !(this.now && this.now.tile === i) && !(this.was && this.k < 1 && this.was.tile === i)), at = focus.clone(); if (!now) at.addScaledVector(this.vel, this.pace * 1.5); // (made for where he will be while it shows)
    if (at.distanceToSquared(focus) > 1600) at.sub(focus).setLength(40).add(focus); this.place(this.back, at, dir, px, _v.set(0, 0, 0));
    this.job = { tile, at, dir: dir.clone(), matrix: new THREE.Matrix4(), t: 0, now, done: false, begun: false, L: null, i: 0, all: W.stirred }; this.seen = W.stirred - W.passing; this.since = 0;
  }
  // where things are, for the shaders. The window's middle in the map that comes is handed over as the two suns' shadow `intensity`, not otherwise used (with the number of the map before it)
  tell() {
    const T = this.now, S = this.sun.shadow; if (!T) return; S.matrix.copy(T.matrix); _c.copy(this.at).applyMatrix4(T.matrix); S.intensity = T.tile + Math.min(0.999, Math.max(0, _c.x)); this.own.shadow.intensity = _c.y;
    const B = this.was; GOING[16] = B && this.k < 1 ? 1 - this.k : 0; if (B) { B.matrix.toArray(GOING, 0); GOING[17] = B.tile; }
  }
}
