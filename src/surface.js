// What things are made of: one small tiling noise texture, used to break up every flat colour
// in the world: soil and grass on the ground, weathering on walls, grain on rock.
import * as THREE from 'three';
import { mulberry32 } from './util.js';
import { PHONE } from './perf.js';
import { BENCH } from './look.js';
import { FINE, SURF, SURF_MEAN } from './surfdata.js';
import { OWN_AT, OWN_GLSL } from './carry.js';
import { count, fetchImage, fetchRaw, file } from './files.js';

// r: soft clouds, g: fine speckle, b: vertical streaks. Tiles.
export const noiseMap = (() => {
  const N = 256, r = mulberry32(5), data = new Uint8Array(N * N * 4);
  const layer = (cx, cy) => { // smooth value noise, cx by cy cells, wrapping
    const g = Float32Array.from({ length: cx * cy }, r), out = new Float32Array(N * N), s = (k) => k * k * (3 - 2 * k);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = (x / N) * cx, fy = (y / N) * cy, x0 = fx | 0, y0 = fy | 0, tx = s(fx - x0), ty = s(fy - y0), x1 = (x0 + 1) % cx, y1 = (y0 + 1) % cy;
      const a = g[y0 * cx + x0], b = g[y0 * cx + x1], c = g[y1 * cx + x0], d = g[y1 * cx + x1];
      out[y * N + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
    }
    return out;
  };
  const sum = (...l) => { const out = new Float32Array(N * N); let lo = 9, hi = -9; for (let i = 0; i < out.length; i++) { for (const [a, k] of l) out[i] += a[i] * k; lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); } return out.map((v) => (v - lo) / (hi - lo)); };
  const soft = sum([layer(4, 4), 0.5], [layer(8, 8), 0.27], [layer(16, 16), 0.14], [layer(32, 32), 0.07], [layer(64, 64), 0.04]);
  const fine = sum([layer(32, 32), 0.25], [layer(64, 64), 0.35], [layer(128, 128), 0.4]);
  const streak = sum([layer(64, 4), 0.5], [layer(128, 8), 0.3], [layer(32, 32), 0.2]);
  for (let i = 0; i < N * N; i++) { data[i * 4] = soft[i] * 255; data[i * 4 + 1] = fine[i] * 255; data[i * 4 + 2] = streak[i] * 255; data[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
  return t;
})();

// ---- scanned surfaces ----
// Real grass, soil, rock, bark, concrete, sheet metal and so on (scripts/bake_surfaces.py), all in two texture
// arrays that every material shares: the colour of each as a ratio to its own average, so the game's palette
// still says what colour a thing is, and its relief (red, green: the normal map; blue: height).
// (the finer ones, of cloth and kit and furniture, are in a second pair of arrays, numbered on from the first)
const ALL = [...SURF, ...FINE];
export const LAY = Object.fromEntries(ALL.map((s, i) => [s.name, i])); LAY.enamel = ALL.length; // (enamel: smooth painted steel. It has no scan of its own)
const blank = (r, g, b) => { const t = new THREE.DataArrayTexture(new Uint8Array(ALL.length * 4).map((_, i) => [r, g, b, 255][i % 4]), 1, 1, ALL.length); t.needsUpdate = true; return t; };
const NEUTRAL = Math.round(255 * (1.055 * SURF_MEAN ** (1 / 2.4) - 0.055));
export const surfA = { value: blank(NEUTRAL, NEUTRAL, NEUTRAL) }, surfN = { value: blank(128, 128, 128) };
const fineA = { value: blank(NEUTRAL, NEUTRAL, NEUTRAL) }, fineN = { value: blank(128, 128, 128) };
surfA.value.colorSpace = fineA.value.colorSpace = THREE.SRGBColorSpace;
// the clouds (scripts/bake_sky.py); none until they have loaded
export const cloudMap = new THREE.DataTexture(new Uint8Array([0, 0, 128, 255]), 1, 1); cloudMap.needsUpdate = true;
// (The heavy deck comes as a small picture of its own: in one with the others, their edges showed in it as thin outlines.)
const picture = (url) => fetchImage(url).catch(() => null);
// the moon (scripts/bake_moon.py): a plain grey disc until it has loaded
export const moonMap = new THREE.Texture(); moonMap.colorSpace = THREE.SRGBColorSpace; moonMap.anisotropy = 4;
{ const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.fillStyle = '#c4c4c0'; x.fillRect(0, 0, 4, 4); moonMap.image = c; moonMap.needsUpdate = true; }
export const loadSky = (base = './') => Promise.all(['sky', 'deck', 'moon'].map((k) => picture(file(base, `surf/${k}.webp`)))).then(([im, deck, moon]) => {
  if (moon) { moonMap.dispose(); moonMap.image = moon; moonMap.needsUpdate = true; }
  if (!im) return false;
  {
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true });
    x.setTransform(1, 0, 0, -1, 0, im.height); x.drawImage(im, 0, 0); const px = new Uint8Array(x.getImageData(0, 0, im.width, im.height).data.buffer);
    if (deck) { x.imageSmoothingQuality = 'high'; x.drawImage(deck, 0, 0, im.width, im.height); const d = x.getImageData(0, 0, im.width, im.height).data; for (let i = 2; i < px.length; i += 4) px[i] = d[i]; }
    cloudMap.dispose(); cloudMap.image = { data: px, width: im.width, height: im.height };
    cloudMap.wrapS = THREE.RepeatWrapping; cloudMap.magFilter = cloudMap.minFilter = THREE.LinearFilter; cloudMap.generateMipmaps = false; cloudMap.onUpdate = () => { cloudMap.image.data = null; cloudMap.onUpdate = null; }; cloudMap.needsUpdate = true; return true;
  }
});
// Fetches the pictures and fills the arrays; until then (or if they cannot be had) everything is plain.
// The pixels of a set of pictures, one after another: worked out by a worker (unpack.js), or null if it cannot.
function unpack(urls, size) {
  return new Promise((go) => {
    try {
      if (typeof OffscreenCanvas === 'undefined') { go(null); return; }
      const w = new Worker(new URL('./unpack.js', import.meta.url), { type: 'module' }), end = (v) => { w.terminate(); go(v); };
      w.onmessage = ({ data }) => (data.more ? count(data.more) : end(data.out || null)); w.onerror = () => end(null); w.postMessage({ urls, size });
    } catch (e) { go(null); }
  });
}
async function unpackHere(urls, size) {
  const data = new Uint8Array(size * size * 4 * urls.length), c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true });
  const imgs = await Promise.all(urls.map((u) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = u; })));
  imgs.forEach((im, i) => {
    x.setTransform(1, 0, 0, -1, 0, size); x.drawImage(im, 0, 0, size, size); // (upside down: a texture's rows run upward)
    data.set(x.getImageData(0, 0, size, size).data, i * size * size * 4);
  });
  return data;
}
// The same pictures in the form a phone's graphics chip reads as they are (scripts/bake_astc.py): a ninth of the memory and of the
// traffic to it, sharp at a distance without being worked out again, and nothing to unpack. native: can this device read them?
let astc; export function native() { if (astc === undefined) { const c = document.createElement('canvas').getContext('webgl2'); astc = !!(c && c.getExtension('WEBGL_compressed_texture_astc')); const x = c && c.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } return astc; }
export async function fetchNative(url, w, h, layers, block) {
  const data = await fetchRaw(url), mips = []; let at = 0;
  for (;;) { const n = Math.ceil(w / block) * Math.ceil(h / block) * 16 * layers; mips.push({ data: data.subarray(at, at + n), width: w, height: h }); at += n; if (w === 1 && h === 1) break; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); }
  if (at !== data.length) throw new Error('size of ' + url); return mips;
}
export async function loadSurfaces(base = './', small = false) {
  const load = async (set, tag, suffix, size, srgb) => {
    const urls = set.map((_, i) => file(base, `surf/${tag}${i}${suffix}.webp`)), data = (await unpack(urls, size)) || (await unpackHere(urls, size));
    const t = new THREE.DataArrayTexture(data, size, size, set.length);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = srgb ? 8 : PHONE ? 1 : 2; // (the colour is what blurs into streaks on ground seen from the side)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; // on the graphics card now: no need of a second copy
    t.needsUpdate = true;
    return t;
  };
  if (native()) try {
    const get = async (name, size, layers, block, srgb) => {
      const t = new THREE.CompressedArrayTexture(await fetchNative(file(base, `surf/${name}.astc`), size, size, layers, block), size, size, layers, block === 5 ? THREE.RGBA_ASTC_5x5_Format : THREE.RGBA_ASTC_6x6_Format);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = srgb ? 4 : 1; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.onUpdate = () => { for (const m of t.mipmaps) m.data = null; t.onUpdate = null; }; t.needsUpdate = true; return t;
    };
    [surfA.value, surfN.value, fineA.value, fineN.value] = await Promise.all([get('s', 1024, SURF.length, 6, true), get('sn', 512, SURF.length, 5, false), get('f', 512, FINE.length, 6, true), get('fn', 512, FINE.length, 5, false)]); return true;
  } catch (e) { console.warn('native surfaces', e); }
  try { [surfA.value, surfN.value, fineA.value, fineN.value] = await Promise.all([load(SURF, '', '', small ? 512 : 1024, true), load(SURF, '', 'n', small ? 256 : 512, false), load(FINE, 'f', '', small ? 256 : 512, true), load(FINE, 'f', 'n', small ? 256 : 512, false)]); return true; } catch (e) { console.warn('surfaces', e); return false; }
}
const LEFT = (v) => (BENCH ? `if (gProbe.x == 4) return ${v}; ` : ''); // (look.js)
export const SURF_GLSL = `
  uniform mediump sampler2DArray uSA, uSN;
  vec3 surfC(vec2 uv, float l) { ${LEFT('vec3(1.0)')}return texture(uSA, vec3(uv, l)${PHONE ? ', -0.5' : ''}).rgb * ${(1 / SURF_MEAN).toFixed(4)}; }
  vec3 surfR(vec2 uv, float l) { ${LEFT('vec3(0.0, 0.0, 0.5)')}vec3 t = texture(uSN, vec3(uv, l)).rgb; return vec3(t.xy * 2.0 - 1.0, t.z); }
  // the same two where not every pixel asks: with how fast uv runs across the picture given
  vec3 surfCG(vec2 uv, vec2 dx, vec2 dy, float l) { ${LEFT('vec3(1.0)')}return textureGrad(uSA, vec3(uv, l), dx${PHONE ? ' * 0.7071' : ''}, dy${PHONE ? ' * 0.7071' : ''}).rgb * ${(1 / SURF_MEAN).toFixed(4)}; }
  vec3 surfRG(vec2 uv, vec2 dx, vec2 dy, float l) { ${LEFT('vec3(0.0, 0.0, 0.5)')}vec3 t = textureGrad(uSN, vec3(uv, l), dx, dy).rgb; return vec3(t.xy * 2.0 - 1.0, t.z); }
`;
// Through a thermal sight snow is cold, not white: how much of the ground's snow is taken off (against a sight that has already turned itself down among it), and whether what is white with it, leaves and far hills, is held to the grey of the rest
export const COLD = { value: 0 }, RIME = { value: 0 }, RIME_GLSL = 'diffuseColor.rgb /= 1.0 + uRime * 5.0 * max(0.0, min(diffuseColor.r, diffuseColor.g) - 0.1);\n';
export const surfUniforms = (sh) => { sh.uniforms.uSA = surfA; sh.uniforms.uSN = surfN; sh.uniforms.uFA = fineA; sh.uniforms.uFN = fineN; };
// either set, by one number (the change of uv from pixel to pixel is worked out by the caller, outside any branch)
const f4 = (v) => v.toFixed(4);
const GLOSS = ALL.map((s) => ({ paint: 0.4, leather: 0.32, rubber: 0.16, tread: 0.45, chipped: 0.15, corrugated: 0.25, table: 0.3, tiles: 0.35, nylon: 0.05 }[s.name] || 0));
// What is known of each scan: how many of it go to the metre, and its gloss. Handed to the shader from outside: written into
// it as a table, it tips a big shader over the size a graphics card runs at full width, and everything drawn with it
// takes half as long again; worked out for each vertex instead, it costs more still.
export const madeOf = { value: null };
export const MADE_GLSL = `uniform vec4 uMade[${ALL.length + 1}];\n`;
export const ANY_GLSL = SURF_GLSL + `
  uniform mediump sampler2DArray uFA, uFN;
  vec3 anyC(vec2 uv, float l, vec2 dx, vec2 dy) { ${LEFT('vec3(1.0)')}return (l < ${SURF.length}.0 - 0.5 ? textureGrad(uSA, vec3(uv, l), dx, dy).rgb : textureGrad(uFA, vec3(uv, l - ${SURF.length}.0), dx, dy).rgb) * ${f4(1 / SURF_MEAN)}; }
  vec3 anyR(vec2 uv, float l, vec2 dx, vec2 dy) { ${LEFT('vec3(0.0, 0.0, 0.5)')}vec3 t = l < ${SURF.length}.0 - 0.5 ? textureGrad(uSN, vec3(uv, l), dx, dy).rgb : textureGrad(uFN, vec3(uv, l - ${SURF.length}.0), dx, dy).rgb; return vec3(t.xy * 2.0 - 1.0, t.z); }
`;
// The shine of a surface under the plain lighting: the sun's glint where the sun reaches, and the sky mirrored at a slant.
export const SHEEN_GLSL = `
  #if NUM_DIR_LIGHTS > 0 && NUM_HEMI_LIGHTS > 0
  if (gloss > 0.01) {
    vec3 sV = normalize(vViewPosition), sL = directionalLights[0].direction; float sF = pow(1.0 - clamp(dot(normal, sV), 0.0, 1.0), 4.0);
    vec3 sunIn = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.004));
    float up = dot(reflect(-sV, normal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
    reflectedLight.directDiffuse += min(sunIn, vec3(2.0)) * pow(max(dot(normal, normalize(sV + sL)), 0.0), mix(14.0, 70.0, gloss)) * gloss * (0.8 + 2.0 * sF);
    reflectedLight.indirectDiffuse += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, smoothstep(-0.2, 0.5, up)) * gloss * (0.035 + 0.3 * sF);
  }
  #endif`;
// how much of each scan a made thing shows, and how deep its relief is
const SPAN = { sand: 3, concrete: 2.6, plaster: 2.4, corrugated: 1.6, paint: 1.4, planks: 1.5, bark: 1.1, cloth: 0.5, nylon: 0.4, knit: 0.4, leather: 0.7, rubber: 1.1, tread: 0.7, burlap: 0.42, canvas: 1.6, ceiling: 2.4, table: 1.2, carpet: 0.8, tiles: 2.4, claytiles: 2.4, slates: 2.8 };
const TILE = ALL.map((s) => 1 / (SPAN[s.name] || s.size));
madeOf.value = Float32Array.from([...ALL.flatMap((_, i) => [+f4(TILE[i]), +f4(GLOSS[i]), 1, 1]), 0.9, 0.2, 0.32, 0.015]); // (third and fourth: how much of the noise and of the scan there is to be seen)

// The surface of made things (buildings, props, vehicles): `lay` on each vertex is the scan it is made of plus
// one, or 0 for plain paint, which gets only the noise. Laid flat over each face, from above or from the side.
export function weathered(mat, { scale = 0.45, amount = 0.5 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseMap }; sh.uniforms.uMade = madeOf; surfUniforms(sh);
    const many = sh.instancing, own = many ? 'varying vec3 vOp; varying mediump vec3 vOn;\n' : ''; // (a thing drawn on its own: its pixels work these out, see carry.js)
    // (Nothing goes to the pixels as a `flat` value, here or anywhere: Safari then keeps another copy of the triangles for every part of a list that is ever
    // drawn, 600 MB of them, which no iPhone has. All three corners of a triangle have the same number, and it is rounded.)
    sh.vertexShader = 'attribute float lay, hgt; varying float vLay; varying mediump float vHg;\n' + own + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vLay = lay; vHg = hgt;
      #ifdef USE_INSTANCING
      vOp = position; vOn = normal;
      if (lay > 0.5) { vOp = (instanceMatrix * vec4(position, 1.0)).xyz; vOn = normalize(mat3(instanceMatrix) * normal); }
      else vOp *= length(instanceMatrix[0].xyz);
      #endif`);
    sh.fragmentShader = 'uniform sampler2D uNoise; uniform mat3 normalMatrix; varying float vLay; varying mediump float vHg;\n' + (own || OWN_GLSL) + MADE_GLSL + ANY_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${many ? '' : OWN_AT('vOp', 'vOn')}
      vec3 an = abs(vOn); int ax = an.y > max(an.x, an.z) + 0.003 ? 1 : an.x > an.z + 0.003 ? 0 : 2; // (a face at exactly 45 degrees must not waver between two)
      bool across = ax == 1 && an.x > an.z + 0.08; // (a roof sloping the other way: its tiles and sheets run down it too)
      vec2 fp = ax == 1 ? (across ? vOp.zx : vOp.xz) : ax == 0 ? vOp.zy : vOp.xy, wq = fp * ${scale.toFixed(3)};
      float made = step(0.5, vLay), li = max(0.0, floor(vLay - 0.5));
      vec4 md = uMade[int(li)]; vec2 worn = mix(vec2(1.0), md.zw, made); vec3 wn = texture2D(uNoise, wq).rgb, wb = texture2D(uNoise, wq * 0.19).rgb;
      float grit = wb.r * 0.5 + wn.g * 0.28 + (ax == 1 ? wn.r : wn.b) * 0.22;
      diffuseColor.rgb *= 1.0 + (grit - 0.5) * mix(${(amount * 2).toFixed(2)}, 0.7 * worn.x, made);
      vec2 suv = fp * md.x, sdx = dFdx(suv)${PHONE ? ' * 0.7' : ''}, sdy = dFdy(suv)${PHONE ? ' * 0.7' : ''}; // (a phone's picture is drawn smaller than it is shown: the detail for the size it is shown at)
     
      vec3 sr = anyR(suv, li, sdx, sdy); float gloss = md.y * made;
      diffuseColor.rgb *= mix(vec3(1.0), anyC(suv, li, sdx, sdy), made * worn.y * (li == ${LAY.plaster}.0 ? 0.55 : li == ${LAY.canvas}.0 ? 0.35 : li == ${LAY.table}.0 ? 0.4 : 1.0));
      if (vHg > 0.98 && ax != 1) { // an outside wall: splashed and damp at its foot, streaked by the rain running from the eaves
        float hy = vHg - 1.0; vec2 sq = vec2(fp.x, 0.0); float n1 = texture2D(uNoise, sq * 0.31 + 0.2).r, n2 = texture2D(uNoise, vec2(fp.x * 1.7, fp.y * 0.045)).r, n3 = texture2D(uNoise, fp * 0.6).g;
        float foot = 1.0 - smoothstep(0.02, 0.10 + 0.24 * n1, hy + (n3 - 0.5) * 0.07), run = smoothstep(0.52, 0.8, n2) * smoothstep(0.25, 1.0, hy);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.47, 0.40), foot * 0.8) * (1.0 - 0.34 * run) * (1.0 - 0.3 * smoothstep(0.93, 1.0, hy));
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 su = ax == 0 || across ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), sv = across ? vec3(1.0, 0.0, 0.0) : ax == 1 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
        vec3 dn = (su * sr.x + sv * sr.y) * made * worn.y;
        #ifdef WORLD_SURF
        normal = normalize(normal + mat3(viewMatrix) * dn);
        #else
        normal = normalize(normal + normalMatrix * dn);
        #endif
      }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + SHEEN_GLSL);
  };
  return mat;
}

// One scan over any single thing with a material of its own (gloves, goggles, cans, a canopy), in that thing's own
// space: `tile` is the metres one repeat covers, `depth` how strong its relief is. `own`: each piece of it brings its own
// places for the scan (attributes dp, dn), so that the grain runs along every board (box.js).
export function dress(mat, name, { tile = 0.4, depth = 1, amount = 1, own = false } = {}) {
  const l = LAY[name], prev = mat.onBeforeCompile, lit = !mat.isMeshStandardMaterial;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r); surfUniforms(sh);
    sh.vertexShader = (own ? 'attribute vec3 dp; attribute vec3 dn;\n' : '') + 'varying vec3 vDp; varying vec3 vDn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n ' + (own ? 'vDp = dp; vDn = dn;' : 'vDp = position; vDn = normal;'));
    sh.fragmentShader = 'uniform mat3 normalMatrix; varying vec3 vDp; varying vec3 vDn;\n' + ANY_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 dA = abs(vDn); int dx = dA.y > max(dA.x, dA.z) ? 1 : dA.x > dA.z ? 0 : 2;
      vec2 dq = (dx == 1 ? vDp.xz : dx == 0 ? vDp.zy : vDp.xy) * ${f4(1 / tile)}, dqx = dFdx(dq), dqy = dFdy(dq);
      vec3 dR = anyR(dq, ${l}.0, dqx, dqy); float gloss = ${f4(GLOSS[l])};
      diffuseColor.rgb *= mix(vec3(1.0), anyC(dq, ${l}.0, dqx, dqy), ${f4(amount)});`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + normalMatrix * ((dx == 0 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)) * dR.x + (dx == 1 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0)) * dR.y) * ${f4(depth)});`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + (lit ? SHEEN_GLSL : ''));
  };
  const key = mat.customProgramCacheKey.bind(mat), tag = `|${name}${tile}${depth}${amount}${own ? 'own' : ''}`;
  mat.customProgramCacheKey = () => key() + tag;
  return mat;
}

// Rock: the scan from the two sides it faces most, and on its upper faces what has settled there: moss in the
// woods, snow in the mountains, sand in the desert. Placed by the world, so no two boulders look alike.
export function rockMaterial(cap, capCol, capFrom) {
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseMap }; surfUniforms(sh); sh.uniforms.uCap = { value: new THREE.Color(capCol) };
    sh.vertexShader = 'varying vec3 vWp; varying vec3 vWn;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vWp = (instanceMatrix * vec4(position, 1.0)).xyz; vWn = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))));
      #else
      vWp = position; vWn = normal;
      #endif`);
    sh.fragmentShader = 'uniform sampler2D uNoise; uniform vec3 uCap; varying vec3 vWp; varying vec3 vWn;\n' + SURF_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 wN = normalize(vWn), bw = pow(abs(wN), vec3(5.0)); bw /= bw.x + bw.y + bw.z;
      vec2 ux = vWp.zy * 0.36, uy = vWp.xz * 0.36, uz = vWp.xy * 0.36;
      float hside = step(bw.z, bw.x), ws = bw.x + bw.z; vec2 us = mix(uz, ux, hside);
      vec3 rs = surfR(us, ${LAY.rock}.0), rt = surfR(uy, ${LAY.rock}.0);
      vec3 rc = surfC(us, ${LAY.rock}.0) * ws + surfC(uy, ${LAY.rock}.0) * bw.y;
      float big = texture2D(uNoise, (vWp.xz + vWp.y) * 0.045).r;
      vec3 dn = (mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), hside) * rs.x + vec3(0.0, 1.0, 0.0) * rs.y) * ws + vec3(rt.x, 0.0, rt.y) * bw.y;
      dn *= 1.5;
      float hgt = rs.z * ws + rt.z * bw.y;
      float cap = smoothstep(${capFrom.toFixed(2)}, ${(capFrom + 0.22).toFixed(2)}, wN.y + dn.y * 0.25 + (big - 0.5) * 0.7 - (hgt - 0.5) * 0.25);
      vec3 cr = surfR(uy * 1.3, ${LAY[cap]}.0);
      diffuseColor.rgb *= rc * (0.72 + 0.56 * big);
      diffuseColor.rgb = mix(diffuseColor.rgb, uCap * surfC(uy * 1.3, ${LAY[cap]}.0), cap);
      dn = mix(dn, vec3(cr.x, 0.0, cr.y), cap);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + mat3(viewMatrix) * dn);`);
  };
  mat.customProgramCacheKey = () => 'rock' + cap;
  return mat;
}
