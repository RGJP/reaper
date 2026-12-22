// The finishing pass, on the High and Balanced presets (Performance draws straight to the screen as before).
// The frame (world, then the gun over it) is drawn into a high-range buffer; from that, a bloom chain picks out
// what is brighter than white (lamps, muzzle flashes, the sun off snow and metal) at half, quarter and eighth
// size and spreads it; then one pass puts it all together: the bloom, a colour grade that follows the hour,
// the tone curve (the renderer's own, with its exposure), a light sharpen, a vignette and a faint grain.
// Under night vision and thermal it stands aside: those have their own look (main.js setOptic). The frame is then drawn
// just as it would be on the screen, into a plain buffer, and copied over.
// The antialiasing belongs to these buffers, so the screen itself needs none (it would be a second set of samples, kept
// and resolved for nothing). And the samples are resolved here, once a frame, then thrown away: left to itself three.js
// does it after each part of the frame, and has a phone write every sample of colour and depth out to memory besides.
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// bright part, then a 13-tap downsample (as in the dual-filter bloom): soft and cheap
const DOWN = `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThresh; varying vec2 vUv;
  vec3 tap(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
  void main() {
    vec3 c = tap(vec2(0.0)) * 0.5 + (tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0))) * 0.125;
    if (uThresh > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uThresh, uThresh * 1.8, l) * min(1.0, 4.0 / max(l, 1e-3)); } // (capped, so a single hot pixel never flares)
    gl_FragColor = vec4(c, 1.0);
  }`;
const UP = `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
  void main() {
    vec3 c = vec3(0.0);
    c += texture2D(tSrc, vUv + vec2(-1.0, 0.0) * uTexel).rgb + texture2D(tSrc, vUv + vec2(1.0, 0.0) * uTexel).rgb;
    c += texture2D(tSrc, vUv + vec2(0.0, -1.0) * uTexel).rgb + texture2D(tSrc, vUv + vec2(0.0, 1.0) * uTexel).rgb;
    c += (texture2D(tSrc, vUv + vec2(-0.7, -0.7) * uTexel).rgb + texture2D(tSrc, vUv + vec2(0.7, 0.7) * uTexel).rgb + texture2D(tSrc, vUv + vec2(-0.7, 0.7) * uTexel).rgb + texture2D(tSrc, vUv + vec2(0.7, -0.7) * uTexel).rgb) * 0.5;
    gl_FragColor = vec4(c / 6.0, 1.0);
  }`;
const FINAL = `uniform sampler2D tScene, tBloom; uniform vec2 uTexel; uniform float uBloom, uTime, uSharp, uVig;
  uniform vec3 uLift, uGain; uniform float uSat; varying vec2 vUv;
  // (toneMapping() and linearToOutputTexel() come with the material: toneMapped)
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    // a light sharpen (the picture's own detail back, after the antialiasing)
    vec3 n = texture2D(tScene, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tScene, vUv - vec2(uTexel.x, 0.0)).rgb
           + texture2D(tScene, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tScene, vUv - vec2(0.0, uTexel.y)).rgb;
    c = max(c + (c - n * 0.25) * uSharp, 0.0);
    c += texture2D(tBloom, vUv).rgb * uBloom;
    // the grade: shadows toward the hour's tint, highlights toward its light, and the colour a touch richer
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, uSat);
    c = c * uGain + uLift * (1.0 - smoothstep(0.0, 0.6, l));
    gl_FragColor = vec4(toneMapping(c), 1.0);
    // the game's own muted film grade (main.js: every material does this when drawn straight to the screen)
    gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))), gl_FragColor.rgb, 0.84) * vec3(1.0, 0.99, 0.98);
    gl_FragColor = linearToOutputTexel(gl_FragColor);
    // the lens: corners a little darker, and a fine grain so flat areas never band
    vec2 v = vUv - 0.5; gl_FragColor.rgb *= 1.0 - uVig * dot(v, v) * 1.6;
    gl_FragColor.rgb += (hash(vUv * 1024.0 + uTime) - 0.5) * 0.012;
  }`;

export class Post {
  constructor(renderer, screenAA) { // screenAA: the screen smooths its own edges (the Performance preset)
    this.r = renderer; this.on = false; this.w = 0; this.h = 0; this.screenAA = screenAA; this.open = null; this.sz = new THREE.Vector2();
    const gl = (this.gl = renderer.getContext()), slim = gl.getExtension('EXT_color_buffer_float') ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } : { type: THREE.HalfFloatType }; // (32 bits a pixel, or 64)
    const hf = { ...slim, depthBuffer: false };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...slim, samples: 4, resolveDepthBuffer: false });
    this.flat = new THREE.WebGLRenderTarget(4, 4, { samples: 4, resolveDepthBuffer: false }); this.flat.texture.internalFormat = 'RGBA8'; this.flat.texture.colorSpace = THREE.SRGBColorSpace; this.flat.isXRRenderTarget = true; // (three.js's word for "treat it as the screen": tone curve and all)
    const blit = gl.blitFramebuffer.bind(gl); gl.blitFramebuffer = (...a) => { if (!this.open || renderer.getRenderTarget() !== this.open) blit(...a); }; // (not yet: see resolve)
    this.mips = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(4, 4, hf));
    this.ups = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, hf));
    const mk = (frag, u) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.down = mk(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThresh: { value: 0 } });
    this.up = mk(UP, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }); this.up.blending = THREE.AdditiveBlending; // (each level up is added onto the one below)
    this.fin = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FINAL, depthTest: false, depthWrite: false, toneMapped: true,
      uniforms: { tScene: { value: null }, tBloom: { value: null }, uTexel: { value: new THREE.Vector2() }, uBloom: { value: 0.55 }, uTime: { value: 0 },
        uSharp: { value: 0.22 }, uVig: { value: 0.32 }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1.08 } },
    });
    this.copy = mk('uniform sampler2D tSrc; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tSrc, vUv).rgb, 1.0); }', { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.down); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  size() {
    const v = this.r.getDrawingBufferSize(this.sz), w = v.x, h = v.y, t = this.open;
    if (t.width !== w || t.height !== h) t.setSize(w, h);
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
    this.ups.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
  }
  // the hour's grade: warm low sun, a cool blue night, a clean neutral midday
  grade(tod, snow = 0, look = null) {
    const u = this.fin.uniforms, h = tod ? tod.hour ?? 12 : 12, night = tod && tod.night;
    const low = Math.max(0, 1 - Math.abs(Math.min(Math.abs(h - 7), Math.abs(h - 18.5))) / 2.5); // near sunrise or sunset
    if (night) { u.uGain.value.set(0.92, 0.98, 1.1); u.uLift.value.set(0.0, 0.004, 0.012); u.uSat.value = 0.95; }
    else { u.uGain.value.set(1 + 0.08 * low, 1 + 0.01 * low, 1 - 0.07 * low - 0.02 * snow); u.uLift.value.set(0.0, 0.003, 0.008 + 0.006 * snow); u.uSat.value = 1.06 - 0.04 * snow; }
    u.uVig.value = (look && look.vig) || 0.32;
    if (look) { u.uSat.value = look.sat; if (look.gain) u.uGain.value.set(...look.gain); if (look.lift) u.uLift.value.set(...look.lift); } // (the start screen and the opening: stage.js)
  }
  begin() { this.open = this.on ? this.scene : this.screenAA ? null : this.flat; if (!this.open) return; this.size(); this.r.setRenderTarget(this.open); }
  resolve() {
    const t = this.open, gl = this.gl, S = this.r.state, P = this.r.properties.get(t); this.open = null;
    S.bindFramebuffer(gl.READ_FRAMEBUFFER, P.__webglMultisampledFramebuffer); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.__webglFramebuffer);
    gl.blitFramebuffer(0, 0, t.width, t.height, 0, 0, t.width, t.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    S.bindFramebuffer(gl.READ_FRAMEBUFFER, null); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
  pass(mat, src, dst, texel) {
    mat.uniforms.tSrc.value = src.texture; mat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height).multiplyScalar(texel);
    this.quad.material = mat; this.r.setRenderTarget(dst); this.r.render(this.qs, this.qc);
  }
  end(time) {
    if (!this.open) return;
    const r = this.r, ac = r.autoClear, flat = this.open === this.flat; this.resolve();
    r.autoClear = true; // (these cover every pixel, but a phone told to clear need not fetch what was there)
    if (flat) { this.pass(this.copy, this.flat, null, 1); r.autoClear = ac; return; }
    // bloom: down three times (the first keeps only what is brighter than white), then back up, adding
    this.down.uniforms.uThresh.value = 1.0; this.pass(this.down, this.scene, this.mips[0], 1);
    this.down.uniforms.uThresh.value = 0; this.pass(this.down, this.mips[0], this.mips[1], 1); this.pass(this.down, this.mips[1], this.mips[2], 1);
    r.autoClear = false;
    this.pass(this.up, this.mips[2], this.mips[1], 1); this.pass(this.up, this.mips[1], this.mips[0], 1);
    r.autoClear = true;
    const u = this.fin.uniforms;
    u.tScene.value = this.scene.texture; u.tBloom.value = this.mips[0].texture; u.uTexel.value.set(1 / this.w, 1 / this.h); u.uTime.value = time % 100;
    this.quad.material = this.fin; r.setRenderTarget(null); r.render(this.qs, this.qc);
    r.autoClear = ac;
  }
}
