// Sniper optic. With the eye right up to the eyepiece the picture through it fills nearly the whole
// view: the scene is drawn across the window at the optic's magnification, and only the far edges
// fall away into the dark of the tube. That shading and the reticle are an overlay (#scope in
// index.html and style.css).
import * as THREE from 'three/webgpu';

export class Scope {
  constructor(game) {
    this.g = game;
    // covers the whole window at the optic's zoom (the HUD projects with it too)
    this.aim = new THREE.PerspectiveCamera(26, 1, 0.1, 3000);
  }

  get active() { return this.g.player.scoped; }

  // Line the optic camera up with the player's view.
  sync() {
    const cam = this.g.camera, aim = this.aim;
    aim.fov = this.g.player.scopeFov; aim.aspect = this.g.camera.aspect; // the same shape as the canvas (see fit in main.js)
    aim.position.copy(cam.position); aim.quaternion.copy(cam.quaternion);
    aim.updateProjectionMatrix(); aim.updateMatrixWorld();
  }

  // The camera the world is drawn with (by the post pass, gfx.js), with the same layers as the main
  // camera at this moment: our own body is left out, as it is in first person.
  aimCamera() { this.aim.layers.mask = this.g.camera.layers.mask; return this.aim; }
}
