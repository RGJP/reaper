// The sun's shadows. Nearly all that casts one never moves: buildings, rocks, trees. Those are drawn once, into a map of
// their own, and again only when the sun has moved, the player has walked off the middle of it or something in it has
// changed. The live map is a copy of that one with what moves (men, vehicles, animals) drawn on top; from one update to
// the next only the patches where they were are put back. Both are a little wider than the 100 m the shadows reach, and
// stay put while the player walks about in them: it is the window that is looked through that follows him, texel by texel
// (main.js, the shadow in lights_fragment_begin). The picture is the one it always was.
import * as THREE from 'three';

export const STILL = 5; // render layer of what never moves (World.cull); trees throw theirs from layer 3 (World.plants)
export const WINDOW = 8 / 18; // half the window, in widths of the map
const HALF = 50, MARGIN = 0.35, _x = new THREE.Vector3(), _y = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4();

// A shadow map as slim as it can be: 16 bits of depth (6 mm steps, thirty of them inside the bias) and a token colour
// layer, where three.js would keep 32 and 32. That is a quarter of the memory to clear, write and read on every update.
export function slimMap(n) {
  const d = new THREE.DepthTexture(n, n, THREE.UnsignedShortType), t = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: d });
  d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return t;
}

export class SunShadow {
  // own: the second sun, that throws only the player's shadow; mine(): what throws it
  constructor(renderer, sun, world, own, mine) {
    this.r = renderer; this.sun = sun; this.own = own; this.world = world; this.want = 2048; this.size = 0; // want: texels across the 100 m
    this.dir = new THREE.Vector3(); this.X = this.Y = this.depth = 0; this.due = true; this.seen = -1; this.since = 0; this.rects = []; this.all = true; // rects: where moving things are drawn in the live map now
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
      if (!S.needsUpdate) return;
      if (this.due) { this.due = false; this.all = true; draw.call(M, [still], scene, camera); }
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
    _x.set(0, 1, 0).cross(dir).normalize(); _y.crossVectors(dir, _x);
    const x = focus.dot(_x), y = focus.dot(_y), z = focus.dot(dir), X = Math.round(x / px), Y = Math.round(y / px), W = this.world;
    // (the sun creeps on a degree at a time, and changes are saved up for half a second: drawing it all again is the dearest thing there is)
    this.since++;
    if (this.due || dir.distanceToSquared(this.dir) > 3e-4 || Math.abs(X - this.X) > rim || Math.abs(Y - this.Y) > rim || Math.abs(z - this.depth) > 15 || (W.stirred !== this.seen && this.since > 30)) {
      this.since = 0; this.due = S.needsUpdate = true; this.seen = W.stirred; this.dir.copy(dir); this.X = X; this.Y = Y; this.depth = z;
      for (const l of [this.still, sun]) { l.target.position.copy(focus).addScaledVector(_x, X * px - x).addScaledVector(_y, Y * px - y); l.position.copy(l.target.position).addScaledVector(dir, 150); l.updateMatrixWorld(); l.target.updateMatrixWorld(); }
    }
    // where the window's middle is in the map: handed to the shaders as the two suns' shadow `intensity`, not otherwise used
    S.intensity = 0.5 + (X - this.X) / N; this.own.shadow.intensity = 0.5 + (Y - this.Y) / N;
  }
}
