// The finishing pass, on the High and Balanced presets (Performance draws straight to the screen as before).
// The frame (world, then the gun over it) is drawn into a high-range buffer; from that, a bloom chain picks out
// what is brighter than white (lamps, muzzle flashes, the sun off snow and metal) at a quarter and an eighth
// of the size and spreads it; then one pass puts it all together: the bloom, a colour grade that follows the hour,
// the tone curve (the renderer's own, with its exposure), a light sharpen, a vignette and a faint grain.
// Night vision and thermal are drawn the very same way, with the light turned up (shared.js AMP), and only finished in their own colours (look): no
// bloom, no grade. On the Performance preset the frame is drawn just as it would be on the screen, into a plain buffer, and copied over.
// Only a part of either buffer is drawn in, as large as the frame rate allows (detail.res, perf.js), and stretched over the
// screen at the end: the size can change from one frame to the next, as nothing has to be made anew. (They are made as large
// as the picture has ever been, detail.top: only a step up to a sharpness not seen before makes new ones.)
// The antialiasing belongs to these buffers, so the screen itself needs none (it would be a second set of samples, kept
// and resolved for nothing). And the samples are resolved here, once a frame, then thrown away: left to itself three.js
// does it after each part of the frame, and has a phone write every sample of colour and depth out to memory besides.
import * as THREE from 'three';
import { detail } from './perf.js';
import { DIRECT, Look } from './look.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// bright part, to a quarter of the size (the five looks take in all sixteen pixels), then to an eighth: soft and cheap
// uPart: how much of the source is drawn in
const DOWN = `uniform sampler2D tSrc; uniform vec2 uTexel; uniform vec2 uPart; uniform float uThresh; varying vec2 vUv;
  vec3 raw(vec2 o) { return texture2D(tSrc, min(vUv * uPart + o * uTexel, uPart - uTexel * 0.5)).rgb; }
  vec3 tap(vec2 o) { vec3 c = raw(o); return min(mix(vec3(0.0), c, greaterThanEqual(c, vec3(0.0))), vec3(60.0)); } // (one broken pixel must never be spread into a blot. Compared, as in FINAL: with isnan() it was let through, and came out as bright as can be)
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
const FINAL = `uniform sampler2D tScene, tBloom; uniform vec2 uTexel, uPart; uniform float uBloom, uTime, uSharp, uGrow, uVig, uBright, uRush; uniform vec4 uKeep;
  uniform vec3 uLift, uGain, uTint; uniform float uSat, uGrey, uLess; varying vec2 vUv;
  // (toneMapping() and linearToOutputTexel() come with the material: toneMapped)
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // A broken pixel (it is neither more nor less than anything) counts as black. Found by comparing: isnan(), used even once, made all of this
  // pass a quarter slower, as the compiler then has to work out every sum in it to the letter.
  vec3 whole(vec3 c) { return min(mix(vec3(0.0), c, greaterThanEqual(c, vec3(0.0))), vec3(60.0)); }
  vec3 at(vec2 o) { return whole(texture2D(tScene, min(vUv * uPart + o * uTexel, uPart - uTexel * 0.5)).rgb); }
  // Drawn smaller than the screen, the picture is enlarged along a cubic curve, that keeps edges crisp where a plain stretch
  // smears them: sixteen pixels in five looks (the corners left out). Worked out on the picture as the eye takes it, dark to
  // bright, and held within what is there, so that nothing bright rings. uGrow: how strongly it brings the edges out.
  vec3 eyed(vec2 p) { return sqrt(whole(texture2D(tScene, clamp(p, uTexel * 0.5, uPart - uTexel * 0.5)).rgb)); }
  vec3 grown() {
    vec2 p = vUv * uPart / uTexel, m = floor(p - 0.5) + 0.5, f = p - m, f2 = f * f, f3 = f2 * f; float k = uGrow;
    vec2 w0 = k * (2.0 * f2 - f3 - f), w1 = (2.0 - k) * f3 + (k - 3.0) * f2 + 1.0, w3 = k * (f3 - f2), w2 = 1.0 - w0 - w1 - w3, wm = w1 + w2;
    vec2 a = (m - 1.0) * uTexel, b = (m + w2 / wm) * uTexel, d = (m + 2.0) * uTexel;
    mediump vec3 M = eyed(b), L = eyed(vec2(a.x, b.y)), R = eyed(vec2(d.x, b.y)), T = eyed(vec2(b.x, a.y)), B = eyed(vec2(b.x, d.y)); // (half the digits are plenty for a colour, and a phone does two such sums in the time of one)
    float wM = wm.x * wm.y, wL = w0.x * wm.y, wR = w3.x * wm.y, wT = wm.x * w0.y, wB = wm.x * w3.y;
    mediump vec3 c = (M * wM + L * wL + R * wR + T * wT + B * wB) / (wM + wL + wR + wT + wB);
    // then its detail brought out, by what each spot has over those round it, a little past them and no further: no halos
    mediump vec3 lo = min(M, min(min(L, R), min(T, B))), hi = max(M, max(max(L, R), max(T, B))), more = (hi - lo) * 0.12;
    c = clamp(c + (c - (L + R + T + B) * 0.25) * 0.5, max(lo - more, 0.0), hi + more); return c * c;
  }
  void main() {
    vec3 c;
    if (uGrow > 0.0) c = grown(); else {
      c = at(vec2(0.0));
      // a light sharpen (the picture's own detail back, after the antialiasing)
      vec3 n = at(vec2(1.0, 0.0)) + at(vec2(-1.0, 0.0)) + at(vec2(0.0, 1.0)) + at(vec2(0.0, -1.0));
      c = max(c + (c - n * 0.25) * uSharp, 0.0);
    }
    if (uRush > 0.0) { // going very fast: all but the middle drawn out away from it (bullettime.js)
      vec2 o = vUv - 0.5; float far = smoothstep(0.24, 0.66, length(o * vec2(1.1, 1.0))) * uRush; far *= 1.0 - uKeep.w * (1.0 - smoothstep(uKeep.z, uKeep.z * 1.5, length((vUv - uKeep.xy) * vec2(uTexel.y / uTexel.x * uPart.x / uPart.y, 1.0)))); vec3 s = c; float j = hash(vUv * 911.0 + uTime) * 0.5;
      for (int i = 1; i < 8; i++) s += whole(texture2D(tScene, clamp((vUv - o * far * 0.12 * (float(i) - j) / 7.0) * uPart, uTexel * 0.5, uPart - uTexel * 0.5)).rgb); c = mix(c, s / 8.0, smoothstep(0.0, 0.15, far));
    }
    c += texture2D(tBloom, vUv).rgb * uBloom;
    // the grade: shadows toward the hour's tint, highlights toward its light, and the colour a touch richer
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, uSat);
    c = c * uGain + uLift * (1.0 - smoothstep(0.0, 0.6, l));
    gl_FragColor = vec4(toneMapping(c), 1.0);
    // the game's own muted film grade (main.js: every material does this when drawn straight to the screen)
    gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))), gl_FragColor.rgb, 0.84) * vec3(1.0, 0.99, 0.98);
    gl_FragColor = linearToOutputTexel(gl_FragColor);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))), uGrey) * uTint - uLess; // (goggles)
    // the lens: corners a little darker, and a fine grain so flat areas never band
    vec2 v = vUv - 0.5; gl_FragColor.rgb *= uBright * (1.0 - uVig * dot(v, v) * 1.6);
    gl_FragColor.rgb += (hash(vUv * 1024.0 + uTime) - 0.5) * 0.012;
  }`;

export class Post {
  constructor(renderer, screenAA) { // screenAA: the screen smooths its own edges (the Performance preset)
    this.r = renderer; this.on = false; this.w = 0; this.h = 0; this.screenAA = screenAA; this.open = null; this.sz = new THREE.Vector2();
    const gl = (this.gl = renderer.getContext()), slim = gl.getExtension('EXT_color_buffer_float') ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } : { type: THREE.HalfFloatType }; // (32 bits a pixel, or 64)
    const hf = { ...slim, depthBuffer: false }; this.kind = { ...slim, samples: 4, resolveDepthBuffer: false }; // (what the world is drawn into: the magnifier's picture is of the very same kind, see viewmodel.js)
    this.plain = { samples: 4, resolveDepthBuffer: false }; this.scene = new THREE.WebGLRenderTarget(4, 4, this.kind);
    this.flat = new THREE.WebGLRenderTarget(4, 4, { samples: 4, resolveDepthBuffer: false }); this.flat.texture.internalFormat = 'RGBA8'; this.flat.texture.colorSpace = THREE.SRGBColorSpace; this.flat.isXRRenderTarget = true; // (three.js's word for "treat it as the screen": tone curve and all)
    this.set = DIRECT ? new Look(gl) : null;
    const blit = gl.blitFramebuffer.bind(gl); gl.blitFramebuffer = (...a) => { if (!this.open || renderer.getRenderTarget() !== this.open) blit(...a); }; // (not yet: see resolve)
    this.mips = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, hf)); this.part = new THREE.Vector2(1, 1); this.dim = 0; this.most = 4.2e6;
    const mk = (frag, u) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.down = mk(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uPart: { value: new THREE.Vector2(1, 1) }, uThresh: { value: 0 } });
    this.up = mk(UP, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }); this.up.blending = THREE.AdditiveBlending; // (each level up is added onto the one below)
    this.fin = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FINAL, depthTest: false, depthWrite: false, toneMapped: true,
      uniforms: { tScene: { value: null }, tBloom: { value: null }, uTexel: { value: new THREE.Vector2() }, uPart: { value: this.part }, uBright: { value: 1 }, uRush: { value: 0 }, uKeep: { value: new THREE.Vector4() }, uBloom: { value: 0.8 }, uTime: { value: 0 },
        uSharp: { value: 0.22 }, uGrow: { value: 0 }, uVig: { value: 0.32 }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1.08 } },
    });
    // (sharpened, or enlarged along the same cubic curve, just as the finishing pass does it: see FINAL)
    this.copy = mk(`uniform sampler2D tSrc; uniform vec2 uTexel, uPart; uniform vec3 uTint; uniform float uGrey, uLess, uSharp, uGrow, uBright; varying vec2 vUv;
      vec3 at(vec2 p) { return texture2D(tSrc, clamp(p, uTexel * 0.5, uPart - uTexel * 0.5)).rgb; }
      vec3 grown() {
        vec2 p = vUv * uPart / uTexel, m = floor(p - 0.5) + 0.5, f = p - m, f2 = f * f, f3 = f2 * f; float k = uGrow;
        vec2 w0 = k * (2.0 * f2 - f3 - f), w1 = (2.0 - k) * f3 + (k - 3.0) * f2 + 1.0, w3 = k * (f3 - f2), w2 = 1.0 - w0 - w1 - w3, wm = w1 + w2;
        vec2 a = (m - 1.0) * uTexel, b = (m + w2 / wm) * uTexel, d = (m + 2.0) * uTexel;
        vec3 M = at(b), L = at(vec2(a.x, b.y)), R = at(vec2(d.x, b.y)), T = at(vec2(b.x, a.y)), B = at(vec2(b.x, d.y));
        float wM = wm.x * wm.y, wL = w0.x * wm.y, wR = w3.x * wm.y, wT = wm.x * w0.y, wB = wm.x * w3.y;
        vec3 c = (M * wM + L * wL + R * wR + T * wT + B * wB) / (wM + wL + wR + wT + wB);
        vec3 lo = min(M, min(min(L, R), min(T, B))), hi = max(M, max(max(L, R), max(T, B))), more = (hi - lo) * 0.12;
        return clamp(c + (c - (L + R + T + B) * 0.25) * 0.5, lo - more, hi + more);
      }
      void main() {
        vec3 c; vec2 p = vUv * uPart;
        if (uGrow > 0.0) c = grown(); else { c = at(p); if (uSharp > 0.0) c += (c - (at(p + vec2(uTexel.x, 0.0)) + at(p - vec2(uTexel.x, 0.0)) + at(p + vec2(0.0, uTexel.y)) + at(p - vec2(0.0, uTexel.y))) * 0.25) * uSharp; }
        c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), uGrey) * uTint - uLess;
        gl_FragColor = vec4(clamp(c * uBright, 0.0, 1.0), 1.0);
      }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uPart: { value: this.part }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uGrey: { value: 0 }, uLess: { value: 0 }, uSharp: { value: 0.22 }, uGrow: { value: 0 }, uBright: { value: 1 } });
    for (const n of ['uTint', 'uGrey', 'uLess']) this.fin.uniforms[n] = this.copy.uniforms[n];
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.down); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  // The goggles' colours, worked into the copy to the screen (as filters on the page they had the phone draw the whole
  // screen over several times): white phosphor, a cool blue-white, or the thermal sight's greys.
  look(mode) {
    const u = this.copy.uniforms, nv = mode === 'nvg', th = mode === 'thermal'; u.uGrey.value = nv || th ? 1 : 0; this.goggles = nv || th; this.fin.uniforms.uBloom.value = this.goggles ? 0 : 0.8;
    if (nv) u.uTint.value.set(1.162, 1.215, 1.249); else u.uTint.value.setScalar(th ? 1.08 : 1);
    u.uLess.value = nv ? 0.063 : th ? 0.04 : 0;
  }
  // Dazed by a blast (0 to 4): the picture loses its edge a little, and is brighter. (Never fewer pixels.)
  // keep: a place in the picture that stays sharp, and how far round it (none: 0)
  rush(k, x = 0, y = 0, r = 0) { this.fin.uniforms.uRush.value = k; this.fin.uniforms.uKeep.value.set(x, y, r || 1, r ? 1 : 0); }
  daze(b) { this.dim = b; this.fin.uniforms.uBright.value = this.copy.uniforms.uBright.value = 1 + b * 0.05; }
  // how many pixels high the picture is drawn
  get tall() { return this.r.domElement.height * (DIRECT ? 1 : this.full * detail.res); }
  // of each side of the screen, how much it is drawn at when nothing is held back (`most`: pixels in all)
  get full() { const c = this.r.domElement; return Math.min(1, Math.sqrt(this.most / (c.width * c.height))); }
  // how large the picture is drawn, in pixels
  get share() { return DIRECT ? 1 :  Math.max(0.2, this.full * detail.res); }
  drawn(v) { const k = this.share; this.r.getDrawingBufferSize(v); return v.set(Math.max(1, Math.round(v.x * k)), Math.max(1, Math.round(v.y * k))); }
  size() {
    const v = this.r.getDrawingBufferSize(this.sz), all = this.full * detail.top, w = Math.ceil(v.x * all), h = Math.ceil(v.y * all), t = this.open;
    if (t.width !== w || t.height !== h) t.setSize(w, h);
    const k = this.share, { x: pw, y: ph } = this.drawn(this.sz);
    t.viewport.set(0, 0, pw, ph); this.part.set(pw / w, ph / h); this.fin.uniforms.uSharp.value = this.dim > 0.05 ? 0 : 0.22 + (1 - k) * 0.6; this.fin.uniforms.uGrow.value = this.dim > 0.05 || k > 0.97 ? 0 : 0.5 + (1 - k) * 0.9;
    for (const n of ['uSharp', 'uGrow']) this.copy.uniforms[n].value = this.fin.uniforms[n].value;
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2))));
  }
  // the hour's grade: warm low sun, a cool blue night, a clean neutral midday
  grade(tod, snow = 0, look = null) {
    const u = this.fin.uniforms, h = tod ? tod.hour ?? 12 : 12, n = (tod && tod.dark) || 0, mix = (a, b) => a + (b - a) * n; // (n: how far into the night)
    const low = Math.max(0, 1 - Math.abs(Math.min(Math.abs(h - 7), Math.abs(h - 18.5))) / 2.5); // near sunrise or sunset
    u.uGain.value.set(mix(1 + 0.08 * low, 0.92), mix(1 + 0.01 * low, 0.98), mix(1 - 0.07 * low - 0.02 * snow, 1.1)); u.uLift.value.set(0.0, mix(0.003, 0.004), mix(0.008 + 0.006 * snow, 0.012)); u.uSat.value = mix(1.06 - 0.04 * snow, 0.95);
    if (this.goggles) { u.uGain.value.set(1, 1, 1); u.uLift.value.set(0, 0, 0); u.uSat.value = 1; u.uVig.value = 0; return; }
    u.uVig.value = (look && look.vig) || 0.32;
    if (look) { u.uSat.value = look.sat; if (look.gain) u.uGain.value.set(...look.gain); if (look.lift) u.uLift.value.set(...look.lift); } // (the start screen and the opening: stage.js)
  }
  // A picture for something in the picture (the magnifier), of just the kind the world is drawn in.
  // finished: with the screen's own colours, as the goggles' is.
  glass(finished = false) {
    if (!DIRECT && !finished) return new THREE.WebGLRenderTarget(16, 16, this.kind);
    const t = new THREE.WebGLRenderTarget(16, 16, this.plain); t.texture.internalFormat = 'RGBA8'; t.texture.colorSpace = THREE.SRGBColorSpace; t.isXRRenderTarget = true; return t;
  }
  // straight onto the screen: what every shader finishes its own colour by (look.js)
  tune(lens = false, w = 1, h = 1) { if (this.set) { const v = lens ? this.sz.set(w, h) : this.r.getDrawingBufferSize(this.sz); this.set.set(this.fin.uniforms, this.copy.uniforms, this.r.toneMappingExposure, v.x, v.y, this.on, lens, this.fog); } }
  begin() { if (DIRECT) { this.open = null; this.tune(); this.r.setRenderTarget(null); return; } this.open = this.on ? this.scene : this.screenAA ? null : this.flat; if (!this.open) return; this.size(); this.r.setRenderTarget(this.open); }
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
    if (this.set) this.set.shut(); if (!this.open) return;
    const r = this.r, ac = r.autoClear, flat = this.open === this.flat; this.resolve();
    r.autoClear = true; // (these cover every pixel, but a phone told to clear need not fetch what was there)
    if (flat) { this.pass(this.copy, this.flat, null, 1); r.autoClear = ac; return; }
    if (!this.goggles) {
      // bloom: down twice (the first keeps only what is brighter than white), then back up, adding
      const d = this.down.uniforms; d.uThresh.value = 1.0; d.uPart.value.copy(this.part); this.pass(this.down, this.scene, this.mips[0], 1);
      d.uThresh.value = 0; d.uPart.value.set(1, 1); this.pass(this.down, this.mips[0], this.mips[1], 1);
      r.autoClear = false;
      this.pass(this.up, this.mips[1], this.mips[0], 1);
      r.autoClear = true;
    }
    const u = this.fin.uniforms;
    u.tScene.value = this.scene.texture; u.tBloom.value = this.mips[0].texture; u.uTexel.value.set(1 / this.w, 1 / this.h); u.uTime.value = time % 100;
    this.quad.material = this.fin; r.setRenderTarget(null); r.render(this.qs, this.qc);
    r.autoClear = ac;
  }
}
