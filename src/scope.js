// Sniper optic. Looking through it, only a square in the middle of the window is drawn, at
// the optic's magnification; the tube and everything round it is solid black. The black
// and the reticle are an overlay (#scope in index.html and style.css).
import * as THREE from 'three';

// Lens radius as a fraction of the smaller window side; matches the overlay.
const LENS_R = 0.46;
const RAD = Math.PI / 180;

export class Scope {
  constructor(game) {
    this.g = game;
    // `aim` covers the whole window at the optic's zoom (the HUD projects with it);
    // `lens` is the square crop of that view which is actually rendered.
    this.aim = new THREE.PerspectiveCamera(26, 1, 0.1, 3000);
    this.lens = new THREE.PerspectiveCamera(26, 1, 0.1, 3000);
  }

  get active() { return this.g.player.scoped; }

  // Line the optic cameras up with the player's view.
  sync() {
    const W = innerWidth, H = innerHeight, size = (this.size = 2 * LENS_R * Math.min(W, H));
    const cam = this.g.camera, { aim, lens } = this;
    aim.fov = this.g.player.scopeFov; aim.aspect = W / H;
    lens.fov = 2 * Math.atan(Math.tan(aim.fov * RAD / 2) * size / H) / RAD;
    for (const c of [aim, lens]) {
      c.position.copy(cam.position); c.quaternion.copy(cam.quaternion);
      c.updateProjectionMatrix(); c.updateMatrixWorld();
    }
  }

  render() {
    const r = this.g.renderer, W = innerWidth, H = innerHeight, s = this.size;
    const x = (W - s) / 2, y = (H - s) / 2;
    r.setViewport(x, y, s, s); r.setScissor(x, y, s, s); r.setScissorTest(true);
    r.render(this.g.scene, this.lens);
    r.setScissorTest(false); r.setViewport(0, 0, W, H);
  }
}
