// Another way to draw, only with ?direct in the address: straight onto the screen, every material finishing its own colours. It was
// meant to spare a phone's tiled graphics chip the buffer that post.js draws into. Measured on the Pixel 10 (2026-12-25) it does not: the buffer's
// samples never leave the chip anyway (post.js, resolve), while finishing every leaf that lies behind another took the
// forest from 48 frames a second to 33. Kept to measure against.
// What it goes by sits in one small block that all shaders share: set once a frame, never once for each of them.
import * as THREE from 'three';
import { PHONE } from './perf.js';

export const DIRECT = PHONE && /[?&]direct\b/.test(location.search);
const C = THREE.ShaderChunk, film = `gl_FragColor.rgb = mix( vec3( dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), gl_FragColor.rgb, 0.84 ) * vec3( 1.0, 0.99, 0.98 );`; // the game's own muted film grade
C.finish_light = C.finish_plain = '';
// LENS: a shade of grey (0 to 1) as it is to be on the screen, whatever the light. Where the finishing pass is still to come (post.js), the light it makes that of
C.colorspace_pars_fragment += '\nvec3 lensLight( vec3 c ) { c *= c; return c * 0.3 / max( vec3( 1.02 ) - c, 0.12 ); }\n#define LENS( c ) ' + (DIRECT ? 'lookLens( c )' : '( linearToOutputTexel( vec4( 0.25 ) ).r > 0.3 ? ( c ) : lensLight( c ) )') + '\n#define FOG_COLOR ' + (DIRECT ? 'lookLens( gFog.rgb )' : 'fogColor') + '\n';
C.tonemapping_fragment = `#if defined( TONE_MAPPING )
  gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
  ${film}
#endif`;
if (DIRECT) {
  // gGain: the light's tint, and how rich the colour is; gLift: the shadows' tint (only on what is solid: laid over something it would
  // show as a square), and the vignette; gTint: goggles, and how grey; gMisc: goggles' black, brightness, the exposure, and
  // whether the bare eye is looking (what has no tone curve of its own then gets one, as it does from the finishing pass)
  C.colorspace_pars_fragment += `
  layout( std140 ) uniform Look { highp vec4 gGain, gLift, gTint, gMisc, gSize, gFog; };
  vec3 lookGrade( vec3 c ) { float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); c = mix( vec3( l ), c, gGain.w ) * gGain.rgb;
    #if defined( OPAQUE ) || defined( ALPHA_TO_COVERAGE )
    c += gLift.rgb * ( 1.0 - smoothstep( 0.0, 0.6, l ) );
    #endif
    return max( c, 0.0 ); }
  vec3 lookCurve( vec3 c ) { // (three.js's own ACES, for what is drawn without it)
    c *= gMisc.z / 0.6; c = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ) * c;
    c = ( c * ( c + 0.0245786 ) - 0.000090537 ) / ( c * ( 0.983729 * c + 0.4329510 ) + 0.238081 );
    c = clamp( mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 ) * c, 0.0, 1.0 );
    return mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, 0.84 ) * vec3( 1.0, 0.99, 0.98 ); }
  vec3 lookLens( vec3 c ) { vec2 v = gl_FragCoord.xy * gSize.xy - 0.5; c = mix( c, vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), gTint.w ) * gTint.rgb - gMisc.x; c *= gMisc.y * ( 1.0 - gLift.w * dot( v, v ) * 1.6 );
    #if defined( OPAQUE ) || defined( ALPHA_TO_COVERAGE )
    c += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) * 0.008; // (a fine grain, so that skies never band)
    #endif
    return max( c, 0.0 ); }
`;
  // What only adds light (GLOW) is worked out as light in full, then laid on so that it takes the place of the dark that is left:
  // a plain sum of two finished colours comes out far too bright, and white
  C.tonemapping_fragment = `#ifdef GLOW
  gl_FragColor = vec4( gl_FragColor.rgb * gl_FragColor.a, 1.0 );
#endif
#if defined( TONE_MAPPING )
  #define LOOK_DONE
  gl_FragColor.rgb = toneMapping( lookGrade( gl_FragColor.rgb ) );
  ${film}
#endif`;
  C.colorspace_fragment = `#ifndef LOOK_DONE
  #ifdef GLOW
  gl_FragColor = vec4( gl_FragColor.rgb * gl_FragColor.a, 1.0 );
  #endif
  if ( gMisc.w > 0.5 ) gl_FragColor.rgb = lookCurve( lookGrade( gl_FragColor.rgb ) );
#endif
gl_FragColor = linearToOutputTexel( gl_FragColor );
gl_FragColor.rgb = lookLens( gl_FragColor.rgb );`;
  // shaders with no ending of their own: C.finish_light for a glow, C.finish_plain for what covers
  C.finish_light = 'gl_FragColor.rgb *= gl_FragColor.a; if ( gMisc.w > 0.5 ) gl_FragColor.rgb = linearToOutputTexel( vec4( lookCurve( lookGrade( gl_FragColor.rgb ) ), 1.0 ) ).rgb; gl_FragColor = vec4( lookLens( gl_FragColor.rgb ), 1.0 );';
  C.finish_plain = 'if ( gMisc.w > 0.5 ) gl_FragColor.rgb = lookLens( linearToOutputTexel( vec4( lookCurve( lookGrade( gl_FragColor.rgb ) ), 1.0 ) ).rgb );'; // (and what covers, and has no ending of its own)
}

// The measuring page (bench.js, only with ?bench): one number all shaders can see, by which part of their work is left out
// while the game runs. 1: pixels one flat colour, the corners' work all done; 2: no corner ever reaches the picture; 3: no shadow looked up;
// 4: no photographed surface looked up.
export const BENCH = /[?&]bench\b/.test(location.search) && !DIRECT;
if (BENCH) {
  const block = '\nlayout( std140 ) uniform Probe { highp ivec4 gProbe; };\n';
  C.colorspace_pars_fragment += block; C.uv_pars_vertex += block; C.project_vertex += '\nif ( gProbe.x == 2 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );\n';
  C.clipping_planes_fragment = '\nif ( gProbe.x == 1 ) { gl_FragColor = vec4( 0.2, 0.2, 0.2, 1.0 ); return; }\n' + C.clipping_planes_fragment;
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(/(float getShadow\([^)]*\) \{)/g, '$1 if ( gProbe.x == 3 ) return 1.0;');
}
// How whatever only adds light is laid on: { ...SHINE } among a material's settings
export const SHINE = DIRECT ? { blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, defines: { GLOW: 1 } } : { blending: THREE.AdditiveBlending };
if (DIRECT) { // (three.js's own materials take no defines when they are made, nor pass them on to a copy)
  const M = THREE.Material.prototype, copy = M.copy; M.defines = null;
  M.copy = function (from) { copy.call(this, from); if (from.defines && !this.isShaderMaterial) this.defines = { ...from.defines }; return this; };
  const mixed = 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );'; if (!C.fog_fragment.includes(mixed)) console.error('look: three.js fog changed');
  C.fog_fragment = C.fog_fragment.replace(mixed, `
  #ifdef GLOW
  gl_FragColor.rgb *= 1.0 - fogFactor; // (haze dims a glow; its own colour is there already, and would show the glow's square)
  #else
  gl_FragColor.rgb = mix( gl_FragColor.rgb, FOG_COLOR, fogFactor );
  #endif`);
}
// the distance's own colour, finished once a frame here instead of at every pixel
const _f = new THREE.Vector3(), lum = (v) => v.x * 0.2126 + v.y * 0.7152 + v.z * 0.0722, s01 = (x) => Math.min(1, Math.max(0, x)), rgb = (x) => (x < 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
function finished(c, fin, exposure, bare) {
  const v = _f.set(c.r, c.g, c.b); if (bare) {
    const l = lum(v), s = fin.uSat.value, G = fin.uGain.value, L = fin.uLift.value, t = s01(l / 0.6), k = 1 - t * t * (3 - 2 * t), e = exposure / 0.6;
    const x = Math.max(0, (l + (v.x - l) * s) * G.x + L.x * k) * e, y = Math.max(0, (l + (v.y - l) * s) * G.y + L.y * k) * e, z = Math.max(0, (l + (v.z - l) * s) * G.z + L.z * k) * e, q = (a) => (a * (a + 0.0245786) - 0.000090537) / (a * (0.983729 * a + 0.432951) + 0.238081);
    const a = q(0.59719 * x + 0.35458 * y + 0.04823 * z), b = q(0.076 * x + 0.90834 * y + 0.01566 * z), d = q(0.0284 * x + 0.13383 * y + 0.83777 * z);
    v.set(s01(1.60475 * a - 0.53108 * b - 0.07367 * d), s01(-0.10208 * a + 1.10813 * b - 0.00605 * d), s01(-0.00327 * a - 0.07276 * b + 1.07602 * d)); const m = lum(v); v.set(m + (v.x - m) * 0.84, (m + (v.y - m) * 0.84) * 0.99, (m + (v.z - m) * 0.84) * 0.98);
  }
  return v.set(rgb(v.x), rgb(v.y), rgb(v.z));
}

const FULL = new Float32Array([0, 0, 0, 1]);
export class Look {
  constructor(gl) { this.gl = gl; this.v = new Float32Array(24); this.was = new Float32Array(24).fill(-1); this.buf = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.buf); gl.bufferData(gl.UNIFORM_BUFFER, 96, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.buf); }
  // The screen's picture left with nothing see-through in it (leaves smooth their edges by it), or the page behind would shine in
  shut() { const gl = this.gl; gl.colorMask(false, false, false, true); gl.clearBufferfv(gl.COLOR, 0, FULL); gl.colorMask(true, true, true, true); }
  // fin, copy: the uniforms of the finishing passes, which are what the rest of the game sets (post.js); w, h: the picture's size. lens: a picture
  // inside the picture (the magnifier's), whose corners are not the screen's
  set(fin, copy, exposure, w, h, bare, lens = false, fog = null) {
    const v = this.v, g = bare ? fin.uGain.value : null, l = fin.uLift.value, t = copy.uTint.value;
    v[0] = g ? g.x : 1; v[1] = g ? g.y : 1; v[2] = g ? g.z : 1; v[3] = bare ? fin.uSat.value : 1; v[4] = bare ? l.x : 0; v[5] = bare ? l.y : 0; v[6] = bare ? l.z : 0; v[7] = bare && !lens ? fin.uVig.value : 0;
    v[8] = t.x; v[9] = t.y; v[10] = t.z; v[11] = copy.uGrey.value; v[12] = copy.uLess.value; v[13] = lens ? 1 : fin.uBright.value; v[14] = exposure; v[15] = bare ? 1 : 0; v[16] = 1 / w; v[17] = 1 / h; if (fog) finished(fog.color, fin, exposure, bare).toArray(v, 20);
    let same = true; for (let i = 0; i < 24; i++) if (v[i] !== this.was[i]) { same = false; break; } if (same) return; this.was.set(v);
    const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.buf); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, v);
  }
}
