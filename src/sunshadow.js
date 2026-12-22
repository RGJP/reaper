// The sun's shadows. Nearly all that casts one never moves: buildings, rocks, trees. Those are drawn once, into a map of
// their own a little wider than the live one, and again only when the sun has moved, the player has walked off its edge or
// something in it has changed. The live map starts from the part of it round the player, copied across texel for texel,
// and only what moves (men, vehicles, animals) is drawn on top. The picture is the one it always was.
import * as THREE from 'three';

export const STILL = 5; // render layer of what never moves (World.cull); trees throw theirs from layer 3 (World.plants)
const HALF = 50, _x = new THREE.Vector3(), _y = new THREE.Vector3();

// A shadow map as slim as it can be: 16 bits of depth (6 mm steps, thirty of them inside the bias) and a token colour
// layer, where three.js would keep 32 and 32. That is a quarter of the memory to clear, write and read on every update.
export function slimMap(n) {
  const d = new THREE.DepthTexture(n, n, THREE.UnsignedShortType), t = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: d });
  d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return t;
}

export class SunShadow {
  // own: the second sun, that throws only the player's shadow; mine(): what throws it
  constructor(renderer, sun, world, own, mine) {
    const only = { visible: true, layers: { test: () => false }, children: [], traverse() {} };
    this.r = renderer; this.sun = sun; this.world = world; this.dir = new THREE.Vector3(); this.X = this.Y = this.dx = this.dy = 0; this.depth = 0; this.due = true; this.seen = -1; this.size = 0;
    const still = (this.still = new THREE.DirectionalLight('#fff', 0)), a = still.shadow, c = a.camera, s = sun.shadow.camera;
    c.near = s.near; c.far = s.far; c.layers.set(STILL); c.layers.enable(3);
    s.layers.set(0); s.layers.enable(6); // (a shadow camera only uses its own layers when it has more than the default one)
    const M = renderer.shadowMap, draw = M.render, S = sun.shadow, frustum = S.getFrustum;
    M.render = (lights, scene, camera) => {
      if (this.due && S.needsUpdate && (M.autoUpdate || M.needsUpdate)) { this.due = false; draw.call(M, [still], scene, camera); }
      const drawn = S.needsUpdate && (M.autoUpdate || M.needsUpdate);
      // (and the player's is looked for on the player, not all over the island)
      if (lights.includes(own) && (M.autoUpdate || M.needsUpdate)) { only.children = mine().filter(Boolean); draw.call(M, [own], only, camera); if (drawn) draw.call(M, [sun], scene, camera); }
      else draw.call(M, lights, scene, camera);
      if (drawn && S.map) { // nobody reads the colour: a phone need not write it out
        const gl = renderer.getContext(), t = renderer.getRenderTarget(); renderer.setRenderTarget(S.map); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]); renderer.setRenderTarget(t);
      }
    };
    // asked for once the live map has been cleared, before anything is drawn in it
    S.getFrustum = (i) => {
      const gl = renderer.getContext(), P = renderer.properties, from = a.map && P.get(a.map).__webglFramebuffer, to = S.map && P.get(S.map).__webglFramebuffer, n = this.size;
      if (from && to) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
        gl.blitFramebuffer(this.dx, this.dy, this.dx + n, this.dy + n, 0, 0, n, n, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, to);
      }
      return frustum.call(S, i);
    };
  }
  // Point it at a place. It moves in whole texels, so still shadows never crawl.
  aim(focus, dir) {
    const sun = this.sun, n = sun.shadow.mapSize.x, px = 2 * HALF / n, rim = n / 16, a = this.still.shadow;
    if (this.size !== n) { this.size = n; a.mapSize.set(n + rim * 2, n + rim * 2); for (const [q, m] of [[a, n + rim * 2], [sun.shadow, n]]) { if (q.map) { q.map.depthTexture.dispose(); q.map.dispose(); } q.map = slimMap(m); } const c = a.camera, h = HALF + rim * px; c.left = c.bottom = -h; c.right = c.top = h; c.updateProjectionMatrix(); this.due = sun.shadow.needsUpdate = true; }
    _x.set(0, 1, 0).cross(dir).normalize(); _y.crossVectors(dir, _x);
    const x = focus.dot(_x), y = focus.dot(_y), z = focus.dot(dir), X = Math.round(x / px), Y = Math.round(y / px), W = this.world;
    if (this.due || dir.distanceToSquared(this.dir) > 1e-9 || Math.abs(X - this.X) > rim || Math.abs(Y - this.Y) > rim || Math.abs(z - this.depth) > 15 || W.stirred !== this.seen) {
      this.due = true; this.seen = W.stirred; this.dir.copy(dir); this.X = X; this.Y = Y; this.depth = z;
      this.put(this.still, focus, X * px - x, Y * px - y, 0, dir); this.still.updateMatrixWorld(); this.still.target.updateMatrixWorld();
    }
    this.dx = X - this.X + rim; this.dy = Y - this.Y + rim;
    this.put(sun, focus, X * px - x, Y * px - y, this.depth - z, dir);
  }
  put(light, focus, ox, oy, oz, dir) {
    light.target.position.copy(focus).addScaledVector(_x, ox).addScaledVector(_y, oy).addScaledVector(dir, oz);
    light.position.copy(light.target.position).addScaledVector(dir, 150);
  }
}
