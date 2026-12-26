// The sun's shadows. Nearly all that casts one never moves: buildings, rocks, trees. Those are drawn once, into a map of
// their own, and again only when the sun has moved or something in it has changed; when the player has walked off the middle of it, it is moved
// over by as much, and only the strip that is new along its edge is drawn. The live map is a copy of that one with what moves (men, vehicles, animals) drawn on top; from one update to
// the next only the patches where they were are put back. Both are a little wider than the 100 m the shadows reach, and
// stay put while the player walks about in them: it is the window that is looked through that follows him, texel by texel
// (main.js, the shadow in lights_fragment_begin). The picture is the one it always was.
import * as THREE from 'three';

export const STILL = 5; // render layer of what never moves (World.cull); trees throw theirs from layer 3 (World.plants)
export const WINDOW = 8 / 18; // half the window, in widths of the map
const HALF = 50, MARGIN = 0.35, _x = new THREE.Vector3(), _y = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _p = new THREE.Matrix4(), _f = new THREE.Frustum();

// A shadow map as slim as it can be: 16 bits of depth (6 mm steps, six of them inside the bias) and a token colour
// layer, where three.js would keep 32 and 32. That is a quarter of the memory to clear, write and read on every update.
export function slimMap(n) {
  const d = new THREE.DepthTexture(n, n, THREE.UnsignedShortType), t = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: d });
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
    if (!this.job && (off > STEP || dir.distanceToSquared(this.dir) > 3e-4 || (stir !== this.seen && this.age > 60)) || this.job && focus.distanceTo(this.job.at) > WIDE - FAR + 60) {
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

export class SunShadow {
  // own: the second sun, that throws only the player's shadow; mine(): what throws it
  constructor(renderer, sun, world, own, mine, wide) { // wide: a third, for the wide map
    this.wide = new WideShadow(renderer, wide, world);
    this.r = renderer; this.sun = sun; this.own = own; this.world = world; this.want = 2048; this.size = 0; // want: texels across the 100 m
    this.dir = new THREE.Vector3(); this.exact = new THREE.Vector3(); this.over = null; this.X = this.Y = this.depth = 0; this.due = true; this.seen = -1; this.since = 0; this.rects = []; this.all = true; // rects: where moving things are drawn in the live map now
    const only = { visible: true, layers: { test: () => false }, children: [], traverse() {} };
    const still = (this.still = new THREE.DirectionalLight('#fff', 0)), a = still.shadow, c = a.camera, S = sun.shadow, s = S.camera;
    c.near = s.near; c.far = s.far; c.layers.set(STILL); c.layers.enable(3);
    s.layers.set(0); s.layers.enable(6); // (a shadow camera only uses its own layers when it has more than the default one)
    const M = renderer.shadowMap, draw = M.render, frustum = S.getFrustum;
    M.render = (lights, scene, camera) => {
      if (!lights.includes(own)) { draw.call(M, lights, scene, camera); return; }
      if (!M.autoUpdate && !M.needsUpdate) return;
      // the player's is looked for on the player, not all over the island
      only.children = mine().filter(Boolean); draw.call(M, [own], only, camera);
      this.wide.work(draw, M, only, camera);
      if (!S.needsUpdate) return;
      if (this.due) { this.due = false; this.all = true; if (!this.over || !this.slide(draw, M, scene, camera)) draw.call(M, [still], scene, camera); this.over = null; }
      const direct = renderer.renderBufferDirect, clear = renderer.clear, now = [];
      renderer.clear = () => {}; renderer.renderBufferDirect = (cam, sc, geo, mat, obj, grp) => { this.mark(obj, geo, now); direct.call(renderer, cam, sc, geo, mat, obj, grp); };
      try { draw.call(M, [sun], scene, camera); } finally { renderer.clear = clear; renderer.renderBufferDirect = direct; }
      this.rects = this.few(now);
      const gl = renderer.getContext(), t = renderer.getRenderTarget(); renderer.setRenderTarget(S.map); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]); renderer.setRenderTarget(t); // (nobody reads the colour: a phone need not write it out)
    };
    // asked for once the live map is the one being drawn in, before anything is
    S.getFrustum = (i) => {
      const gl = renderer.getContext(), P = renderer.properties, from = P.get(a.map).__webglFramebuffer, to = P.get(S.map).__webglFramebuffer, n = this.size;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
      for (const [x0, y0, x1, y1] of this.all ? [[0, 0, n, n]] : this.rects) gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, to); this.all = false;
      return frustum.call(S, i);
    };
  }
  // The map of still things moved over by whole texels (over: how many, to the right and up), and what that uncovers drawn: into
  // the live map, which is about to be made anew, and the two change places.
  slide(draw, M, scene, camera) {
    const r = this.r, gl = r.getContext(), a = this.still.shadow, S = this.sun.shadow, n = this.size, [dx, dy] = this.over, fb = (q) => r.properties.get(q).__webglFramebuffer, from = fb(a.map), to = fb(S.map); if (!from || !to) return false;
    const was = r.getRenderTarget(), x0 = Math.max(0, dx), x1 = Math.min(n, n + dx), y0 = Math.max(0, dy), y1 = Math.min(n, n + dy);
    r.setRenderTarget(S.map); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.blitFramebuffer(x0, y0, x1, y1, x0 - dx, y0 - dy, x1 - dx, y1 - dy, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, to); r.setRenderTarget(was);
    const map = S.map, c = a.camera, whole = a.getFrustum, h = c.right; S.map = a.map; a.map = map; map.scissorTest = true;
    const strip = (x, y, w, t) => { // (only what reaches into it is drawn)
      map.scissor.set(x, y, w, t); a.needsUpdate = true;
      a.getFrustum = () => { const k = 2 * h / n, m = 2 * k; _p.makeOrthographic(x * k - h - m, (x + w) * k - h + m, (y + t) * k - h + m, y * k - h - m, c.near, c.far); return _f.setFromProjectionMatrix(_p.multiply(c.matrixWorldInverse)); };
      draw.call(M, [this.still], scene, camera);
    };
    try { if (dx) strip(dx > 0 ? n - dx : 0, 0, Math.abs(dx), n); if (dy) strip(0, dy > 0 ? n - dy : 0, n, Math.abs(dy)); } finally { a.getFrustum = whole; map.scissorTest = false; map.scissor.set(0, 0, n, n); }
    return true;
  }
  // The patch of the map something is drawn in.
  mark(obj, geo, out) {
    const b = obj.boundingSphere || geo.boundingSphere || (geo.computeBoundingSphere(), geo.boundingSphere), n = this.size, V = this.sun.shadow.matrix, put = (m) => {
      _c.copy(b.center).applyMatrix4(m).applyMatrix4(V); const r = (b.radius * m.getMaxScaleOnAxis() + MARGIN) / this.px + 2, x = _c.x * n, y = _c.y * n;
      const q = [Math.max(0, Math.floor(x - r)), Math.max(0, Math.floor(y - r)), Math.min(n, Math.ceil(x + r)), Math.min(n, Math.ceil(y + r))]; if (q[0] < q[2] && q[1] < q[3]) out.push(q);
    };
    if (!obj.isInstancedMesh) { put(obj.matrixWorld); return; }
    const g = geo.boundingSphere || (geo.computeBoundingSphere(), geo.boundingSphere), was = obj.boundingSphere; if (g !== b) { obj.boundingSphere = null; this.mark({ isInstancedMesh: true, count: obj.count, getMatrixAt: (i, m) => obj.getMatrixAt(i, m), matrixWorld: obj.matrixWorld }, geo, out); obj.boundingSphere = was; return; }
    for (let i = 0; i < obj.count; i++) { obj.getMatrixAt(i, _m); put(_m.premultiply(obj.matrixWorld)); }
  }
  // Many patches into a few, joining those that cost least to join.
  few(l) {
    const area = (q) => (q[2] - q[0]) * (q[3] - q[1]), join = (p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])], out = [];
    for (let q of l) { // first whatever overlaps
      for (let i = 0; i < out.length; i++) { const p = out[i]; if (q[0] <= p[2] && q[2] >= p[0] && q[1] <= p[3] && q[3] >= p[1]) { q = join(p, q); out.splice(i, 1); i = -1; } } out.push(q);
    }
    while (out.length > 6) {
      let bi = 0, bj = 1, best = Infinity; for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) { const w = area(join(out[i], out[j])) - area(out[i]) - area(out[j]); if (w < best) { best = w; bi = i; bj = j; } }
      const q = join(out[bi], out[bj]); out.splice(bj, 1); out[bi] = q;
    }
    return out;
  }
  // Point it at a place. The window moves in whole texels, so still shadows never crawl.
  aim(focus, dir) {
    const sun = this.sun, S = sun.shadow, a = this.still.shadow, n = this.want, px = (this.px = 2 * HALF / n), rim = n / 16, N = n + rim * 2;
    if (this.size !== N) {
      this.size = N; const h = HALF + rim * px;
      for (const q of [a, S]) { q.mapSize.set(N, N); if (q.map) { q.map.depthTexture.dispose(); q.map.dispose(); } q.map = slimMap(N); const c = q.camera; c.left = c.bottom = -h; c.right = c.top = h; c.updateProjectionMatrix(); }
      this.due = true;
    }
    this.wide.aim(focus, dir, 2048);
    _x.set(0, 1, 0).cross(dir).normalize(); _y.crossVectors(dir, _x);
    const x = focus.dot(_x), y = focus.dot(_y), z = focus.dot(dir), X = Math.round(x / px), Y = Math.round(y / px), W = this.world;
    // (the sun creeps on a degree at a time, and changes are saved up for half a second: drawing it all again is the dearest thing there is)
    this.since++; const dx = Math.abs(X - this.X) > rim ? X - this.X : 0, dy = Math.abs(Y - this.Y) > rim ? Y - this.Y : 0;
    if (!this.due && (dx || dy) && this.exact.equals(dir) && Math.abs(dx) < N / 4 && Math.abs(dy) < N / 4 && Math.abs(z - this.depth) <= 15 && (W.stirred === this.seen || this.since <= 30)) { // walked off the middle, and nothing else
      this.X += dx; this.Y += dy; this.over = [dx, dy]; this.due = S.needsUpdate = true;
      for (const l of [this.still, sun]) { for (const o of [l.target, l]) { o.position.addScaledVector(_x, dx * px).addScaledVector(_y, dy * px); o.updateMatrixWorld(); } }
    } else if (this.due || dir.distanceToSquared(this.dir) > 3e-4 || Math.abs(X - this.X) > rim || Math.abs(Y - this.Y) > rim || Math.abs(z - this.depth) > 15 || (W.stirred !== this.seen && this.since > 30)) {
      this.since = 0; this.over = null; this.due = S.needsUpdate = true; this.seen = W.stirred; this.dir.copy(dir); this.exact.copy(dir); this.X = X; this.Y = Y; this.depth = z;
      for (const l of [this.still, sun]) { l.target.position.copy(focus).addScaledVector(_x, X * px - x).addScaledVector(_y, Y * px - y); l.position.copy(l.target.position).addScaledVector(dir, 150); l.updateMatrixWorld(); l.target.updateMatrixWorld(); }
    }
    // where the window's middle is in the map: handed to the shaders as the two suns' shadow `intensity`, not otherwise used
    S.intensity = 0.5 + (X - this.X) / N; this.own.shadow.intensity = 0.5 + (Y - this.Y) / N;
  }
}
