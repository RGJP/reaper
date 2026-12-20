// The renderer and everything between the scene and the screen: WebGPU (WebGL 2 where a browser has no
// WebGPU), the three graphics settings, one post-processing pass (view model, bloom, grading, optics,
// tone mapping, sharpening) and a resolution governor that holds 60 frames a second.
//
// Built for a phone first (a Pixel 6 is the reference): on its tile-based GPU multisampling is close to
// free when the samples are thrown away after the resolve, so every tier but Low uses 4x MSAA (with
// alpha to coverage on foliage) instead of a screen-space filter, and all post work is folded into the
// single full-screen pass that has to run anyway. Bloom works from a quarter-size image.
import * as THREE from 'three/webgpu';
import {
  pass, uniform, vec2, vec3, vec4, float, mix, max, min, clamp, dot, length, smoothstep, screenUV, renderOutput, Fn, convertToTexture,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

// The three graphics settings. `ratio` is the most render pixels per CSS pixel (never past the screen's
// own); the governor may take the scene down to `minScale` of that to hold the frame rate.
export const TIERS = {
  low: {
    label: 'Low', ratio: 1, msaa: 0, minScale: 0.7, bloom: 0, shadow: 1024, shadowSpan: 70, shadowEvery: 3, softShadow: 1,
    grass: 0.5, grassSpan: 40, view: 0.8, treeReach: 26, envSize: 64, detail: 0, aniso: 2,
  },
  medium: {
    label: 'Medium', ratio: 1.5, msaa: 4, minScale: 0.62, bloom: 0.25, shadow: 2048, shadowSpan: 100, shadowEvery: 2, softShadow: 1.5,
    grass: 0.8, grassSpan: 52, view: 1, treeReach: 36, envSize: 128, detail: 1, aniso: 4,
  },
  high: {
    label: 'High', ratio: 2, msaa: 4, minScale: 0.55, bloom: 0.35, shadow: 2048, shadowSpan: 130, shadowEvery: 1, softShadow: 2,
    grass: 1, grassSpan: 64, view: 1.15, treeReach: 46, envSize: 256, detail: 2, aniso: 8,
  },
};
// older saves name them differently
export const tierOf = (k) => TIERS[{ performance: 'low', balanced: 'medium' }[k] || k] || TIERS.high;

export async function createRenderer() {
  // ?webgl=1 forces the WebGL 2 path (what browsers without WebGPU get) for testing
  const forceWebGL = /[?&]webgl=1/.test(location.search);
  const r = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance', outputBufferType: THREE.HalfFloatType, forceWebGL, trackTimestamp: true });
  await r.init();
  r.setSize(innerWidth, innerHeight);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}
export const isWebGPU = (r) => !!(r.backend && r.backend.isWebGPUBackend);

// One post-processing chain. Two are kept (with and without the first-person gun on top) so switching
// between them never has to rebuild a shader in the middle of a fight.
export class Post {
  constructor(game) {
    this.g = game; this.r = game.renderer;
    // grading and optics, all live uniforms
    this.u = {
      sat: uniform(0.98), contrast: uniform(1.08), warm: uniform(new THREE.Vector3(1.0, 0.985, 0.97)), cool: uniform(new THREE.Vector3(0.97, 0.99, 1.03)),
      vignette: uniform(0.22), nvg: uniform(0), thermal: uniform(0), vmGain: uniform(1), sharpen: uniform(0), texel: uniform(new THREE.Vector2(1, 1)),
      grain: uniform(0), time: uniform(0),
    };
    this.scale = 1;
  }

  build(tier, vm) {
    this.dispose();
    this.tier = tier;
    const g = this.g, samples = tier.msaa;
    const world = (this.world = pass(g.scene, g.camera, { samples }));
    this.keepOnTile(world);
    const make = (withVm) => {
      const u = this.u;
      let col = world.getTextureNode('output');
      // a light unsharp mask when the scene is drawn below the screen's resolution
      const tex = world.getTextureNode('output');
      if (tier.ratio > 1) {
        const t = u.texel, c0 = tex.sample(screenUV);
        const nb = tex.sample(screenUV.add(vec2(t.x, 0))).add(tex.sample(screenUV.sub(vec2(t.x, 0)))).add(tex.sample(screenUV.add(vec2(0, t.y)))).add(tex.sample(screenUV.sub(vec2(0, t.y))));
        col = max(c0.add(c0.mul(4).sub(nb).mul(u.sharpen.mul(0.25))), vec4(0));
      }
      if (tier.bloom > 0) {
        const b = (this.bloom = this.bloom || bloom(world.getTextureNode('output'), tier.bloom, 0.35, 0.9));
        b.setResolutionScale(0.25);
        col = col.add(b);
      }
      if (withVm) {
        const v = (this.vmPass = this.vmPass || pass(vm.scene, vm.cam, { samples }));
        this.keepOnTile(v); v.autoClear = true;
        const vc = v.getTextureNode('output');
        col = vec4(col.rgb.mul(vc.a.oneMinus()).add(vc.rgb.mul(u.vmGain)), 1);
      }
      // grade in linear light: a touch of contrast round mid grey, saturation, warm highlights and cool shade
      const lum = dot(col.rgb, vec3(0.2126, 0.7152, 0.0722));
      let c = mix(vec3(lum), col.rgb, u.sat);
      c = c.div(0.18).pow(u.contrast).mul(0.18);
      c = c.mul(mix(u.cool, u.warm, smoothstep(0.02, 0.6, lum)));
      let out = renderOutput(vec4(c, 1));
      // optics, on the display picture: white phosphor night vision and a white-hot thermal sight
      const y = dot(out.rgb, vec3(0.299, 0.587, 0.114));
      const nv = vec3(y.mul(1.05)).mul(vec3(0.86, 0.97, 1.0)).add(vec3(0.0, 0.012, 0.018));
      const th = clamp(y.sub(0.5).mul(1.08).add(0.5), 0, 1);
      let o = mix(out.rgb, nv, u.nvg);
      o = mix(o, vec3(th), u.thermal);
      // vignette
      const d = length(screenUV.sub(0.5).mul(vec2(1.0, 0.75)));
      o = o.mul(float(1).sub(smoothstep(0.35, 0.9, d).mul(u.vignette)));
      return vec4(o, 1);
    };
    this.plain = new THREE.RenderPipeline(this.r, make(false)); this.plain.outputColorTransform = false;
    this.withVm = new THREE.RenderPipeline(this.r, make(true)); this.withVm.outputColorTransform = false;
    this.setScale(this.scale);
  }
  // multisampled colour and depth are resolved on the tile and never written out
  keepOnTile(p) {
    const rt = p.renderTarget;
    rt.storeMultisampledColorBuffer = false; rt.storeMultisampledDepthBuffer = false; rt.storeMultisampledStencilBuffer = false;
  }
  setScale(s) {
    this.scale = s;
    if (!this.world) return;
    this.world.setResolutionScale(s);
    if (this.vmPass) this.vmPass.setResolutionScale(s);
    const size = this.r.getDrawingBufferSize(new THREE.Vector2());
    this.u.texel.value.set(1 / Math.max(1, size.x * s), 1 / Math.max(1, size.y * s));
    this.u.sharpen.value = s < 0.98 ? Math.min(0.55, (1 - s) * 1.4) : 0.12;
  }
  render(camera, withVm) {
    this.world.camera = camera;
    (withVm ? this.withVm : this.plain).render();
  }
  dispose() {
    if (this.plain) this.plain.dispose();
    if (this.withVm) this.withVm.dispose();
    if (this.bloom) { this.bloom.dispose(); this.bloom = null; }
    if (this.world) this.world.dispose();
    if (this.vmPass) { this.vmPass.dispose(); this.vmPass = null; }
    this.plain = this.withVm = this.world = null;
  }
}

// Holds 60 frames a second by drawing the scene at a lower resolution when the frame takes too long, and
// going back up when there is room. It looks at the time between frames, which on a phone is set by the GPU.
export class Governor {
  constructor(onScale) { this.onScale = onScale; this.reset(1, 0.6); }
  reset(scale, min) {
    this.scale = scale; this.min = min; this.acc = 0; this.n = -30; this.calm = 0;
    this.gpuMs = 0; this.gpuAt = 0; this.wait = 6; this.quiet = 0; this.probe = null;
  }
  // the GPU's own time per frame, when the device can measure it (see Game.frame)
  gpu(ms) { this.gpuMs = ms; this.gpuAt = performance.now(); }
  set(s) { s = Math.round(Math.min(1, Math.max(this.min, s)) * 40) / 40; if (s !== this.scale) { this.scale = s; this.n = -20; this.onScale(s); } }
  frame(dt) {
    if (dt > 0.1) return; // hitches and tab switches
    if (++this.n <= 0) return;
    this.acc += dt;
    if (this.n < 30) return;
    const avg = this.acc / this.n, win = this.acc; this.acc = 0; this.n = 0;
    const s = this.scale;
    // the GPU's time, if known (a frame paced by the display says nothing of how much is to spare)
    if (performance.now() - this.gpuAt < 1500 && this.gpuMs > 0) {
      const g = this.gpuMs;
      if (g > 14.5 || avg > 0.0185) { this.calm = 0; return this.set(s * Math.sqrt(12.5 / Math.max(g, avg * 1000 * 0.8)) * 0.98); }
      if (g < 10 && avg < 0.0175) { if (++this.calm >= 3) { this.calm = 0; this.set(s + 0.05); } } else this.calm = 0;
      return;
    }
    // otherwise by the frame time alone: down at once when slow
    if (avg > 0.0175) {
      this.calm = 0; this.quiet = 0;
      // a step up that did not hold: back to where it was, and wait longer before the next try
      if (this.probe) { const back = this.probe; this.probe = null; this.wait = Math.min(120, this.wait * 2); return this.set(back); }
      return this.set(s * Math.sqrt(0.0162 / avg) * 0.98);
    }
    if (this.probe) { if (++this.calm >= 2) { this.probe = null; this.calm = 0; this.wait = 6; } return; }
    // a display faster than 60 Hz shows the room to spare directly
    if (avg < 0.0135) { if (++this.calm >= 3) { this.calm = 0; this.set(s + 0.05); } return; }
    this.calm = 0;
    // at 60 Hz the frame time sits on the display's beat whatever the load: now and then try a
    // little more resolution, and keep it only if the frames still come on time
    if (s < 1 && (this.quiet += win) > this.wait) { this.quiet = 0; this.probe = s; this.set(s + 0.05); }
  }
}
export { convertToTexture };
