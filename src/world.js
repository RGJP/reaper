// The island: a 1.1 km landmass split into five biomes (temperate forest, alpine snow,
// red-rock desert, swamp and autumn woods) with hills, lakes, dirt paths and named locations.
import * as THREE from 'three';
import { SHINE } from './look.js';
import { boxGeo } from './quick.js';
import { rockField } from './physics.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { crate, silo, stakes, trunk, watchtower } from './yardworks.js';
import { BODIES } from './bodies.js';
import { painted, vertexMat, fineMat, roomLit } from './merge.js';
import { buildBase } from './bases.js';
import { AT, DECK, HARBOUR, QUAY, SHORE, builtOver, dredge, inBerth, inTunnel, shoreline, walled, yard } from './harbour.js';
import { OWN_AT, OWN_GLSL, WORLD_AT } from './carry.js';
import { ANY_GLSL, COLD, cloudMap, moonMap, noiseMap, rockMaterial, surfUniforms, SURF_GLSL, LAY } from './surface.js';
import { SURF, SURF_MEAN } from './surfdata.js';
import { ROCKS } from './rockdata.js';
import { dressHouse } from './facade.js';
import { Rooms, paneLit } from './rooms.js';
import { dusty, paint, COL } from './props.js';
import { Horizon, REACH } from './horizon.js';
import { GUST_GLSL, Grass, bushFar, bushGeometry, fernGeometry, firFar, firGeometry, leafMaterial, leafyFar, leafyGeometry, paintFar, plainFar, gone, thin } from './flora.js';
import { buildDesert } from './desert.js';
import { Noise2D, fbm, smoothstep, clamp, lerp, mulberry32 } from './util.js';
import { buildLakeLife } from './lakelife.js';
import { buildLitter } from './litter.js';
import { WALLS, heaps, layered, pack, trimmed, wallsFirst, withLods } from './lod.js';
import { burn, fire, hearth } from './campfire.js';
import { WAVES_GLSL, waveMap } from './ripples.js';
import { STILL } from './sunshadow.js';
import { PHONE } from './perf.js';
import { BAKING, openIsle } from './isle.js';
import { Interiors } from './interiors.js';
import { bale, ridgeTent, fencePost, fenceRail } from './remade.js';
import { soft, pillow } from './softgoods.js';
import { AIRBASE, RIGS } from './story.js';
import * as HP from './hollow.js';
import * as PT from './pit.js';
import * as RU from './ruins.js';
import * as NR from './nereid.js';
import * as SK from './shrike.js';
import { buildOutpost } from './outpost.js';
import { Craters } from './craters.js';

import { GROW, HALF, NORTH, moved, north, was } from './layout.js';
export { HALF };
export const CORE = 560 * GROW; // the island proper, a square of five kinds of country; LANDS were added to it
// The sea all round: how high it stands, and (measured inland from the waterline) how the beach rises and the bed falls away.
export const SEA = 1;
const beachUp = (d) => SEA + 0.05 * d + 0.0006 * d * d, bedDown = (s) => SEA - Math.min(16, 0.045 * s + 0.0009 * s * s);
const FALL = 0.1; // past the edge of the height grid the bed goes on down this steeply
const RES = 1280, CS = (HALF * 2) / RES, W1 = RES + 1;
// how many times larger (by area) than the original 500 m island; prop counts scale with it
const AREA = (CORE / 250) ** 2;
// props are bucketed into squares this size so whole buckets can be culled at once
const CHUNK = 80, SLICES = 32; // (of the sea)
const OUT = 650; // how far off the few large things that stand apart (an objective, a lit window) are still drawn
const TILE = 32; // (a side of land: horizon.js) terrain tile size in grid cells (RES must be a multiple)
// Which way a square of the ground is split into its two triangles: one way everywhere, but along the slope where the usual way runs straight down a steep
// one (or its edge stands out in teeth). Not where men have dug: their walls, ladders and roads are laid out on the usual one. a b / c d: its corners' heights
const athwart = (a, b, c, d, x, z) => Math.abs(b - c) - Math.abs(a - d) > 0.7 && !(x > AT.x + 10 && Math.abs(z - AT.z) < 340) && !(x > HP.AT.x - 34 && Math.abs(z - HP.AT.z) < 74) && x > NR.AT.x + 115 && !(Math.abs(x + CS / 2 - PT.AT.x) < 77.5 && Math.abs(z + CS / 2 - PT.AT.z) < 77.5);
const f1 = (v) => v.toFixed(6); // a number written into a shader

// ---------------- biomes ----------------
export const BIOME_IDS = ['forest', 'snow', 'desert', 'swamp', 'autumn'];
const NB = BIOME_IDS.length;
const FOREST = 0, SNOW = 1, DESERT = 2, SWAMP = 3, AUTUMN = 4;
const C = (h) => new THREE.Color(h);
// colours were picked bright; everything that grows or lies on the ground is taken down to natural tones
const _hsl = {};
const earthy = (h) => { const c = C(h); c.getHSL(_hsl, THREE.SRGBColorSpace); const green = _hsl.h > 0.2 && _hsl.h < 0.45; return _hsl.l > 0.8 ? c : c.setHSL(green ? _hsl.h - 0.06 : _hsl.h, _hsl.s * (green ? 0.56 : 0.66), _hsl.l * (green ? 0.7 : 0.84), THREE.SRGBColorSpace); };
// average colours of the ground scans (grass, leaves, soil, sand), a little brighter than the raw scans
const LIE_MEAN = ['grass', 'litter', 'soil', 'sand'].map((n) => SURF[LAY[n]].mean.map((v, i) => v * [1.15, 1.25, 1.15][i])).map((m, i) => (i ? m : [m[0] * 0.78, m[1] * 1.06, m[2] * 0.8]));
const BIOMES = [
  { label: 'Greenwood', ground: ['#74c94a', '#58b23c', '#3f8f33'], rock: '#8f959b', path: '#b9915f', shore: '#e6d39a',
    trees: 0.42, bushes: 1, grass: 1, flowers: 1, grassTint: [1, 1, 1], fog: '#cfe7fa', fogNear: 450, fogFar: 2600,
    bushCols: ['#4f9e35', '#5fae3c', '#3f8a30', '#6dbb43'], rockCol: ['#808285', '#8c8e93', '#76797d'] },
  { label: 'Frostpeaks', ground: ['#eef3f7', '#dfe8ef', '#c9d6e0'], rock: '#7d858c', path: '#c3cad2', shore: '#b9c2c9',
    trees: 0.26, bushes: 0.35, grass: 0, flowers: 0, grassTint: [1, 1, 1], fog: '#e2ecf4', fogNear: 420, fogFar: 2600,
    bushCols: ['#9fb6ab', '#b7c9c0', '#8aa597'], rockCol: ['#8d959c', '#a3abb2', '#7b848b'] },
  { label: 'Sunscar Desert', ground: ['#e7c88a', '#dcb06a', '#c99752'], rock: '#a57e60', path: '#c9a26b', shore: '#ead9a8',
    trees: 0.035, bushes: 0.35, grass: 0.22, flowers: 0, grassTint: [1.7, 1.35, 0.7], fog: '#f1ddbb', fogNear: 480, fogFar: 2600,
    bushCols: ['#a8915a', '#9c7e4a', '#b59d64'], rockCol: ['#a8805f', '#b48c69', '#957054'] },
  { label: 'Murkmire', ground: ['#5b7434', '#4b6430', '#3a4f26'], rock: '#6f7560', path: '#6e5a3e', shore: '#6e5a3e',
    trees: 0.3, bushes: 1.4, grass: 1.1, flowers: 0.15, grassTint: [0.72, 0.85, 0.5], fog: '#b3bda9', fogNear: 220, fogFar: 1500,
    bushCols: ['#4a6a2c', '#56762f', '#3d5a26'], rockCol: ['#6f7a5a', '#5f6a4c', '#7b8466'] },
  { label: 'Emberwood', ground: ['#a9b44e', '#c3a84a', '#8f8a3a'], rock: '#8f8b86', path: '#b98a5a', shore: '#e0c994',
    trees: 0.36, bushes: 1, grass: 1, flowers: 0.8, grassTint: [1.35, 1.05, 0.55], fog: '#ead9bf', fogNear: 450, fogFar: 2600,
    bushCols: ['#c9772e', '#d99a35', '#8faa3e', '#b5532a'], rockCol: ['#88857f', '#96928b', '#7a7770'] },
];
for (const b of BIOMES) {
  b.cA = earthy(b.ground[0]); b.cB = earthy(b.ground[1]); b.cC = earthy(b.ground[2]);
  b.cRock = C(b.rock); b.cPath = earthy(b.path); b.cShore = C(b.shore); b.cFog = C(b.fog);
  b.cBush = b.bushCols.map(earthy); b.cRocks = b.rockCol.map(C);
}
// Region anchors: each point pulls the land around it toward its biome. The input to the
// nearest-anchor test is domain-warped so borders wander instead of forming straight lines.
const ANCHORS = [
  [FOREST, 0, 20], [FOREST, -120, 170], [FOREST, 130, 110], [FOREST, -60, -150],
  [DESERT, 420, 350], [DESERT, 220, 450], [DESERT, 460, 170],
  [SWAMP, -430, 150], [SWAMP, -340, 400], [SWAMP, -480, 380],
  [AUTUMN, 420, -130], [AUTUMN, 260, -220], [AUTUMN, -430, -220],
];

// The snow is a belt of its own across the island, from shore to shore, over whatever the anchors say: the mountains, and the
// headland in the east. North of it, round the air base, the cape is swamp. z where the one ends and the other begins.
// (all of this, and the places, the lakes and the lands below, in the old measures: layout.js)
const SNOW_N = -490, SNOW_S = -277, NORTH_POOLS = [[72, -590, 9], [330, -640, 10], [331, -562, 8], [-18, -522, 8], [414, -552, 8], [0, -558, 9], [-90, -528, 7]];

// `base` places are walled compounds: `half` is half their width, and the ground is levelled
// out to `flat` metres. The others are civilian villages, camps and rock fields.
const base = (name, kind, x, z, half) => ({ name, kind, x, z, half, type: 'base', flat: half * 1.42 + 3, r: half * 1.42 + 27 });
export const POIS = [
  // Greenwood
  base('Camp Halberd', 'fob', -10, 25, 40),
  base('Timberline Depot', 'depot', 185, 165, 38),
  base('Ridgeway Relay', 'outpost', -150, -130, 23),
  { name: 'Pinecrest Lodge', x: -170, z: 150, r: 44, type: 'lodge' },
  { name: 'Fogwood Cabins', x: 30, z: 235, r: 34, type: 'cabins' },
  { name: 'Stonebrook', x: -285, z: -20, r: 36, type: 'rocks' },
  // Frostpeaks
  { ...base('Station Whiteout', 'radar', -260, -410, 30), shift: [-145, -15] },
  { ...base('Glacier Outpost', 'outpost', 40, -430, 22), shift: [-170, -30] },
  { name: 'Icefall Cabins', x: 300, z: -395, r: 34, type: 'cabins', shift: [180, -20] },
  { name: 'Summit Bivouac', x: -60, z: -300, r: 30, type: 'camp', shift: [-60, -85] },
  // Sunscar Desert
  base('Dustline Airfield', 'airfield', 215, 440, 52),
  { name: 'Dusty Gulch', x: 420, z: 330, r: 34, type: 'cabins' },
  { name: 'Mirage Bivouac', x: 310, z: 285, r: 30, type: 'camp' },
  { name: 'Sunbaked Farm', x: 455, z: 160, r: 46, type: 'farm' },
  { name: 'Redrock Spires', x: 110, z: 320, r: 34, type: 'rocks' },
  // Murkmire
  base('Murkwater Fuel Depot', 'fuel', -450, 400, 32),
  { name: 'Bogwater', x: -430, z: 120, r: 34, type: 'cabins' },
  { name: 'Murkhollow Bivouac', x: -300, z: 360, r: 30, type: 'camp' },
  // Emberwood
  base('Fort Copper Ridge', 'fort', 255, -205, 42),
  base('Amberleaf Checkpoint', 'outpost', -430, -215, 20),
  { name: 'Mossy Farm', x: 420, z: -140, r: 46, type: 'farm' },
  // on the east shore, half of it in the water (harbour.js)
  { ...base(HARBOUR, 'port', AT.ox, AT.oz, 62), r: 122, level: DECK, port: true, keep: [150, 260] },
  // On the LANDS outside the square. late: they come after the rest in everything, and nothing that was there makes way for them.
  // Corvane's air base in the far north (airbase.js), and the two posts of the friendly forces (outpost.js)
  { ...base(AIRBASE, 'airbase', 205, -610, 100), r: 215, late: true, low: 10, high: 17, keep: [225, 330] },
  { name: 'BANDIT CP 1', camp: 'WARHORSE', x: 590, z: -320, half: 26, flat: 42, r: 80, type: 'cp', friendly: true, late: true, low: 5, high: 12, keep: [125, 200] },
  { name: 'BANDIT CP 2', camp: 'SENTINEL', x: -100, z: 560, half: 26, flat: 42, r: 80, type: 'cp', friendly: true, late: true, low: 5, high: 12, keep: [125, 200] },
  // Three oil rigs in deep water off the north-west coast (oilrig.js). sea: no land is made for it, no road leads there; level: its decks
  { ...base(RIGS, 'rig', -600, -600, 64), level: SEA + 13, late: true, sea: true, keep: [95, 125] },
  // The compound with a bunker under it, on a cape of its own (hollow.js). fresh: what is strewn over the island is dealt out as if it
  // were not there (see isClear), and then left out where it is
  { ...base(HP.HOLLOW, 'bunker', HP.AT.ox, HP.AT.oz, HP.HALF_YARD), keep: [150, 230], level: HP.TOP, low: HP.TOP, high: HP.TOP, late: true, fresh: true, deep: true },
  // The landing stage off the west coast, and the station under the sea bed below it (nereid.js, lab.js). level: the stage's deck
  { ...base(NR.NEREID, 'lab', NR.AT.ox, NR.AT.oz, 46), keep: [55, 110], level: NR.STAGE.y, late: true, sea: true, lab: true },
  // The open mine on the south coast (pit.js, quarry.js). mine: the ground inside its wire is cut away in steps
  { ...base(PT.REDWATER, 'mine', PT.AT.ox, PT.AT.oz, PT.HALF_YARD), keep: [160, 240], r: 168, level: PT.TOP, low: PT.TOP, high: PT.TOP, late: true, fresh: true, mine: true },
  // The old city on the edge of the desert, which Corvane uses as a depot (ruins.js, oldcity.js). bare: the country under it is as the larger island has it
  { ...base(RU.VESARA, 'ruins', RU.AT.ox, RU.AT.oz, RU.HALF_CITY), late: true, fresh: true, bare: true, ruins: true, stays: true, low: 9, high: 11 },
  // The howitzer battery up in the mountains, with nothing near it (its guns: hardware.js howitzer)
  { ...base('Battery Hoarfrost', 'battery', 206, -383, 38), shift: [-45, 10], late: true, low: 20, high: 75 },
  // The ship at anchor off the south-west coast (shrike.js, warship.js). level: her main deck
  { ...base(SK.SHRIKE, 'warship', SK.AT.ox, SK.AT.oz, 66), keep: [75, 110], level: SK.MAIN, late: true, sea: true, ship: true },
].map((p) => ({ ...p, ...moved(p.x, p.z, p.shift) }));
// Land outside the square, as rounds that run together with it and with each other: the northern cape, the headland in the
// east, the one in the south. x, z, radius.
const LANDS = [
  [205, -610, 207], [40, -555, 105], [380, -550, 105], [-75, -505, 80],
  [590, -320, 112], [500, -300, 95], [555, -395, 70],
  [-100, 560, 112], [-95, 490, 100], [-185, 520, 72],
];
const CAPE = [[580, 470, 112], [495, 425, 90]], ALL_LANDS = [...LANDS, ...CAPE, ...PT.LAND]; // (the last to be added: Hollow Point's, Redwater's)
// The same as they lie now, each as large as it was, and the country that joins them to the rest.
const by = (at, l) => { const m = moved(...at); return l.map(([x, z, r]) => [x + m.x - m.ox, z + m.z - m.oz, r]); };
const NOW = [...by([205, -610], LANDS.slice(0, 4)), ...by([590, -320], LANDS.slice(4, 7)), ...by([-100, 560], LANDS.slice(7)), ...by([590, 470], CAPE), ...by([270, 655], PT.LAND),
  [330, -850 - NORTH, 175], [130, -850 - NORTH, 130], [530, -850 - NORTH, 135], [800, -585, 135], [-190, 800, 130], [760, 640, 115], [440, 905, 115], [385, 820, 130]];
const BEFORE = [...NOW]; NOW.push(...RU.LAND); // (the last of all: where it has moved the shore, what was strewn there goes by the old one: coastWas)
const LAND_BOX = [[-40, 640, -1160 - NORTH, -820 - NORTH], [820, 1060, -715, -455], [-330, -40, 800, 1015]]; // (what each of the three lies in: x, x, z, z)

const LAKES = [
  { name: 'Mirror Lake', x: 90, z: -60, r: 38 },
  { name: 'Glacier Tarn', x: 160, z: -305, r: 34 },
  { name: 'Oasis', x: 340, z: 425, r: 24 },
  { name: 'Bog Pond', x: -355, z: 245, r: 27, murky: true },
  { name: 'Mire Pool', x: -480, z: -5, r: 22, murky: true },
  { name: 'Reed Pool', x: -250, z: 235, r: 19, murky: true },
];

// How a biome dresses the buildings at its locations.
const STYLE = {
  snow: { roof: 'roofSnow' },
  desert: { flat: true, walls: ['adobe', 'adobeRed', 'adobeLight'], roof: 'adobeDark' },
  swamp: { walls: ['bogWood', 'bogWood2', 'wallLog'], roof: 'roofMoss' },
};

function rotXZ(x, z, r) {
  switch (r & 3) {
    case 0: return [x, z];
    case 1: return [z, -x];
    case 2: return [-x, -z];
    default: return [-z, x];
  }
}

const std = (color, rough = 0.85, metal = 0, extra = {}) =>
  new THREE.MeshLambertMaterial({ color, ...extra });

// Window glass: nearly clear face on, mirroring the sky more and more at a slant.
export const glassU = { value: 1 }; // how bright the sky is that it mirrors
function glassMaterial() {
  const m = new THREE.MeshPhongMaterial({ color: '#6f8f98', specular: '#fff3da', shininess: 140, transparent: true, opacity: 0.13, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSkyIn = glassU; sh.fragmentShader = 'uniform float uSkyIn;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      float slant = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
      outgoingLight = mix(outgoingLight, vec3(0.6, 0.74, 0.86) * uSkyIn, 0.25 + 0.6 * slant);
      diffuseColor.a = clamp(mix(diffuseColor.a, 0.75, slant) + dot(reflectedLight.directSpecular, vec3(0.33)), 0.0, 1.0);
      #include <opaque_fragment>`);
  };
  return m;
}

// the light a lit window throws on the wall round it: a soft additive patch, shown only after dark
let haloTex = null;
function haloMaterial(color) {
  if (!haloTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 4, 32, 32, 32);
    for (let i = 0; i <= 16; i++) gr.addColorStop(i / 16, `rgba(255,255,255,${(0.75 * (1 - i / 16) ** 3.2).toFixed(4)})`); // (fading faster than it looks it should: against a dark wall any end to it shows as a rim)
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); haloTex = new THREE.CanvasTexture(c);
  }
  return paneLit(new THREE.MeshBasicMaterial({ map: haloTex, color, transparent: true, opacity: 0.32, ...SHINE, depthWrite: false, visible: false }));
}

const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

const SHADE = 82; // metres round him in which trees throw a shadow into the close map (sunshadow.js)
const BOLES = {}; // the trunks of the trees as rays see them (as drawn in flora.js)
// The far trees' pictures, all of one kind in a single draw. They are kept by 80 m blocks, and what is drawn is the blocks
// that are near enough and in the picture, nearest first.
const _pf = new THREE.Frustum(), _pm = new THREE.Matrix4(), _pv = new THREE.Matrix4(), _pw = new THREE.Matrix4();
const PLAIN = 110; // metres to the middle of a block
class Pictures {
  // plain: a simpler card for those further off than PLAIN, where the outline saves nothing any more
  constructor(world, geo, mat, entries, maxDist, plain = null) {
    this.maxDist = maxDist; this.blocks = []; this.was = ''; this.stale = true; this.age = 0; const by = new Map(), v = new THREE.Vector3();
    for (const e of entries) { const k = world.chunkOf(e.x, e.z); if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
    geo.computeBoundingSphere(); const G = geo.boundingSphere, own = this;
    for (const [k, l] of by) {
      const [cx, cz] = k.split(':').map(Number), b = { id: this.blocks.length, x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK, n: l.length, M: new Float32Array(l.length * 16), C: new Float32Array(l.length * 3), ball: new THREE.Sphere(), d: 0, in: false, put(e, m) { m.toArray(this.M, e.i * 16); own.stale = true; } };
      const box = new THREE.Box3(); l.forEach((e, i) => { e.block = b; e.i = i; e.m.toArray(b.M, i * 16); e.c.toArray(b.C, i * 3); const s = e.m.getMaxScaleOnAxis() * G.radius; v.copy(G.center).applyMatrix4(e.m); box.expandByPoint(v.addScalar(s)); box.expandByPoint(v.addScalar(-2 * s)); });
      box.getBoundingSphere(b.ball); this.blocks.push(b);
    }
    const m = (this.mesh = new THREE.InstancedMesh(geo, mat, entries.length)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(entries.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const add = (m) => { m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.renderOrder = 8; m.matrixAutoUpdate = false; world.scene.add(m); return m; }; add(m); this.far = null;
    if (plain) { const f = (this.far = new THREE.InstancedMesh(plain, mat, entries.length)); f.instanceMatrix.setUsage(THREE.DynamicDrawUsage); f.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(entries.length * 3), 3).setUsage(THREE.DynamicDrawUsage); add(f).renderOrder = 8.1; }
    this.fill(this.blocks);
  }
  pick(p, fog, cam, land) {
    if (this.turn !== land.turn) { this.turn = land.turn; this.age = 60; }
    if (cam) _pf.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const lim = (Math.min(this.maxDist || fog, fog) + CHUNK * 0.72) ** 2, on = this.on || (this.on = []); let miss = !cam; on.length = 0;
    // (those a little out of the picture are taken along, so that a turn does not hand the card a new list every frame)
    for (const b of this.blocks) { b.d = (b.x - p.x) ** 2 + (b.z - p.z) ** 2; if (b.d >= lim || !land.hasTrees(b.x, b.z)) continue; if (cam) { b.ball.radius += 25; const w = _pf.intersectsSphere(b.ball); b.ball.radius -= 25; if (!w) continue; if (!miss && !b.in) miss = _pf.intersectsSphere(b.ball); } on.push(b); }
    if (!miss && !this.stale && ++this.age < 60) return; this.age = 0;
    let key = ''; for (const b of on) { b.off = this.far !== null && b.d > (PLAIN + (b.off ? -8 : 8)) ** 2; key += b.id + (b.off ? ';' : ','); } if (key === this.was && !this.stale) return; this.was = key; on.sort((a, b) => a.d - b.d); this.fill(on, p);
  }
  // one block's plants, those nearest to p first (they hide the others: which leaves are behind must be known before they are drawn)
  sorted(b, p, M, C, n) {
    const far = this.dist || (this.dist = []), ix = this.ix || (this.ix = []), B = b.M; ix.length = b.n; for (let i = 0; i < b.n; i++) { ix[i] = i; far[i] = (B[i * 16 + 12] - p.x) ** 2 + (B[i * 16 + 14] - p.z) ** 2; }
    ix.sort((i, j) => far[i] - far[j]);
    for (let k = 0; k < b.n; k++) { const i = ix[k]; for (let q = 0, a = i * 16, o = (n + k) * 16; q < 16; q++) M[o + q] = B[a + q]; for (let q = 0; q < 3; q++) C[(n + k) * 3 + q] = b.C[i * 3 + q]; }
  }
  fill(on, p = null) {
    for (const b of this.blocks) b.in = false; this.stale = false;
    for (const mesh of this.far ? [this.mesh, this.far] : [this.mesh]) {
      const M = mesh.instanceMatrix, C = mesh.instanceColor; let n = 0; for (const b of on) { if (this.far && (b.off === true) !== (mesh === this.far)) continue; b.in = true; if (p && b.d < PLAIN * PLAIN) this.sorted(b, p, M.array, C.array, n); else { M.array.set(b.M, n * 16); C.array.set(b.C, n * 3); } n += b.n; }
      mesh.count = n; mesh.visible = n > 0; for (const [a, k] of [[M, 16], [C, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = n > 0; }
    }
  }
}

// A piece all of one colour is kept with just that until the pieces are joined, and not with one for each of its corners.
function plainly(g, on) {
  if (!on) { const c = g.userData.plain; if (!c) return; const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; } const A = g.attributes; g.attributes = {}; for (const k in A) { g.setAttribute(k, A[k]); if (k === g.userData.after) g.setAttribute('color', new THREE.BufferAttribute(a, 3)); } delete g.userData.plain; delete g.userData.after; return; }
  const C = g.attributes.color; if (!C || C.itemSize !== 3 || !(C.array instanceof Float32Array)) return; const a = C.array; for (let i = 3; i < a.length; i++) if (a[i] !== a[i % 3]) return;
  const names = Object.keys(g.attributes), at = names.indexOf('color'); if (at < 1) return; g.userData.after = names[at - 1]; g.userData.plain = a.slice(0, 3); g.deleteAttribute('color'); // (put back in the same place: they are joined in that order)
}

export class World {
  constructor(scene, rng) {
    this.scene = scene;
    this.rng = rng;
  }
  // The land itself. (In pieces: see pace.js.)
  async build(pace) {
    const rng = this.rng; await pace.step('ground');
    this.n1 = new Noise2D(rng); this.n2 = new Noise2D(rng); this.n3 = new Noise2D(rng); this.n4 = new Noise2D(rng);
    this._w = new Float32Array(NB); this._w2 = new Float32Array(NB);
    this.kept = POIS.filter((p) => !p.bare).map((p) => { const [r0, r1] = p.keep || [p.r, p.r + 70]; return { dx: p.x - p.ox, dz: p.z - p.oz, x: p.x, z: p.z, r0, r1, shore: !!p.keep, snow: p.oz < -380 && p.oz > -440 }; }).sort((a, b) => b.shore - a.shore); // (see `keep`)
    this.buildBiomeGrid();

    this.pois = POIS.map((p) => ({ ...p }));
    this.flats = [...this.pois.filter((p) => p.late && !p.sea), ...this.pois.filter((p) => !p.late)]; // (the older a place, the more the ground is as it wants it)
    for (const p of this.pois) { p.h = p.level ?? this.naturalHeight(p.x, p.z); if (p.late && !p.sea) p.h = clamp(p.h, p.low, p.high); p.biome = this.dominantBiome(p.x, p.z); }
    this.lakes = LAKES.map((l) => ({ ...l, ...moved(l.x, l.z) }));
    this.buildPaths();
    this.addSwampPools(rng);
    // The coast bends out round every place and named lake near it, so nothing that was dry gets wet. A little pool caught by it
    // is given up (`sunk`), but still counts wherever the island's dice are thrown, so the rest of the map stays as it was.
    this.capes = this.pois.filter((p) => !p.port && !p.late).map((p) => ({ x: p.ox, z: p.oz, r: p.flat ? p.flat + 22 : p.r * 0.9 + 18 })).concat(this.lakes.filter((L) => !L.pool).map((L) => ({ x: L.ox, z: L.oz, r: L.r * 1.75 + 14 })))
      .filter((c) => Math.max(Math.abs(c.x), Math.abs(c.z)) + c.r > 440);
    for (const L of this.lakes) L.sunk = !!L.pool && this.coastFrom(L.x, L.z) < L.r * 1.75 + 14;
    for (const L of this.lakes) {
      this.shapeLake(L);
      const rim = this.flatHeight(L.x, L.z);
      L.rim = rim; L.level = rim - (L.pool ? 0.8 : 1.3); L.bottom = rim - (L.pool ? 1.6 : 2.8);
    }
    // backwards-compatible handle on the main lake
    this.lake = this.lakes[0];

    // (made ready beforehand, if it was: isle.js)
    const isle = (this.isle = await openIsle(import.meta.env.BASE_URL)); if (BAKING) this.rec = { pieces: [], shapes: [], dice: 0 };
    this.heights = isle ? isle.get('heights') : new Float32Array(W1 * W1); this.coast = isle ? isle.get('coast') : new Float32Array(W1 * W1);
    let maxH = -1e9;
    if (!isle) for (let iz = 0; iz <= RES; iz++) {
      for (let ix = 0; ix <= RES; ix++) {
        const h = this.computeHeight(-HALF + ix * CS, -HALF + iz * CS);
        this.heights[iz * W1 + ix] = h; this.coast[iz * W1 + ix] = Math.max(-1000, this.coastFrom(-HALF + ix * CS, -HALF + iz * CS)); // (no deeper out there, and it packs: islebake.js)
      }
      if (iz % 8 === 7) await pace.at(0.1 + 0.8 * iz / RES);
    }
    if (!isle) await this.settleSnow((k) => pace.at(0.9 + 0.1 * k)); for (const h of this.heights) if (h > maxH) maxH = h;
    this.maxH = maxH + 0.5;

    this.cDirt = new THREE.Color('#b9915f'); this.cMud = new THREE.Color('#7f6a4a');
    this.cGrassDark = new THREE.Color('#4a6b35'); this.cGravel = new THREE.Color('#857d70');

    this.footprints = [];
    this.lootSpots = [];
    this.chestSpots = [];
    this.ladders = [];
    this.houses = [];
    this.interiors = new Interiors(this); // furniture, put in once every building and base is up
    this.trees = []; this.things = []; this.sown = [];
    this.parts = new Map(); this.aparts = []; // (places that can be blown up whole, whose meshes are their own: toc.js, warship.js. {minX, maxX, minZ, maxZ, y, list})
    this.animated = [];
    this.movers = []; // the same for what stands apart because it can move
    this.stirred = this.passing = 0; // stirred goes up when anything that never moves comes, goes or changes; passing, with it, when that is only because he has moved
    this.about = []; // those of `culled` that are out now, some hundreds of the thousands there are (skyline.js goes through them every frame)
    this.culled = []; // { obj, x, z, r, maxDist }
    this.grassOn = true;
    this.groves = []; this.pictures = []; this.horizon = new Horizon(HALF); if (isle) { this.horizon.isle = isle; this.horizon.tall = isle.get('tall'); isle.begin(this); } this.matList = new Map([[vertexMat, 0], [fineMat, 1]]);
    this.cullTick = 0;
    this.time = 0;

    this.mats = {
      stone: std('#8d9096'), trim: std('#b9b4a6'), ceiling: std('#c6c0b2'), glass: glassMaterial(),
      // a room lit behind a window at night: lamplight in homes, tubes in the bases (shown only after dark)
      winWarm: new THREE.MeshBasicMaterial({ color: '#f2b25c', visible: false }), winCool: new THREE.MeshBasicMaterial({ color: '#c9d8e6', visible: false }),
      winHaloWarm: haloMaterial('#ffb35a'), winHaloCool: haloMaterial('#bcd2ff'),
      wood: std('#8a5a3b'), woodDark: std('#5e3b26'), plank: std('#8d7350'), crateWood: std('#a58a62'), bark: std('#6a5341'),
      wallCream: std('#c4b797'), wallBlue: std('#8d9ba3'), wallOrange: std('#a98a68'),
      wallMint: std('#9aa58e'), wallLog: std('#9b6a42'), wallPink: std('#b39e93'),
      roofRed: std('#7d4539'), roofBlue: std('#4b5c68'), roofGreen: std('#4c5d49'),
      roofBrown: std('#6b4630'), roofGrey: std('#59636e'),
      barn: std('#8c5546'), metal: std('#8395a5', 0.55, 0.35), metalDark: std('#4d5862', 0.6, 0.3),
      tentA: std('#6b6746'), tentB: std('#5c6152'), tentC: std('#8c8060'),
      hay: std('#b89d55'), dark: std('#2c2c2c'), fence: std('#d9c7a3'),
      towerSteel: std('#5a6052'), towerDeck: std('#7d6f55'), silo: std('#a9b0b4', 0.5, 0.3), flag: std('#8e2f28'),
      roofSnow: std('#eef4f8', 0.7), adobe: std('#dcb487', 0.95), adobeRed: std('#c98b61', 0.95), adobeLight: std('#ead2ab', 0.95),
      adobeDark: std('#a5714a', 0.95), bogWood: std('#5d5140', 0.95), bogWood2: std('#6c6a4a', 0.95), roofMoss: std('#4d6332', 0.95),
      fire: new THREE.MeshBasicMaterial({ color: '#ffae3b' }),
    };
    // what each is made of: the scan its colour is laid over (surface.js)
    for (const [scan, names] of Object.entries({
      plaster: 'wallCream wallBlue wallOrange wallMint wallPink adobe adobeRed adobeLight adobeDark', concrete: 'stone', corrugated: 'metal metalDark silo', claytiles: 'roofRed roofBrown', slates: 'roofBlue roofGreen roofGrey', ceiling: 'ceiling', canvas: 'tentA tentB tentC', grass: 'hay',
      bark: 'bark', planks: 'crateWood wood woodDark plank wallLog barn fence towerDeck bogWood bogWood2', paint: 'towerSteel trim', snow: 'roofSnow', moss: 'roofMoss',
    })) for (const n of names.split(' ')) this.mats[n].userData.lay = LAY[scan];
    // What a round has to get through, in metres of wood, for the things built of something a rifle
    // round goes through: plank walls and decks, logs, canvas, tin. Stone, brick, plaster and adobe are
    // not here: those stop it (see weapons.js, flyRound).
    { const M = this.mats; this.pen = new Map([[M.barn, 0.04], [M.plank, 0.05], [M.wood, 0.05], [M.woodDark, 0.05], [M.fence, 0.03], [M.bogWood, 0.05], [M.bogWood2, 0.05],
      [M.tentA, 0.003], [M.tentB, 0.003], [M.tentC, 0.003], [M.metal, 0.03], [M.metalDark, 0.03], [M.towerDeck, 0.05], [M.wallLog, 0.3]]);
      // and what a round strikes there, for what flies off it (Effects.impact); anything else is stone
      this.surf = new Map([[M.barn, 'wood'], [M.plank, 'wood'], [M.wood, 'wood'], [M.woodDark, 'wood'], [M.fence, 'wood'], [M.bogWood, 'wood'], [M.bogWood2, 'wood'],
        [M.towerDeck, 'wood'], [M.wallLog, 'wood'], [M.tentA, 'cloth'], [M.tentB, 'cloth'], [M.tentC, 'cloth'], [M.metal, 'metal'], [M.metalDark, 'metal'],
        [M.towerSteel, 'metal'], [M.silo, 'metal']]); }

    await pace.step('terrain'); this.buildTerrain(); await pace.at(0.8);
    this.buildSky();
    this.buildWater();
  }

  // A natural outline for each lake: a few lobes and bays round the circle it was planned as,
  // and on the bigger ones a reedy islet. Fixed by where the lake is, not by the island's dice.
  shapeLake(L) {
    const r = mulberry32((Math.round((L.ox ?? L.x) * 7919) ^ Math.round((L.oz ?? L.z) * 104729) ^ 0x9e3779b9) >>> 0);
    L.harm = [2, 3, 4, 5, 7].map((k, i) => ({ k, a: [0.15, 0.1, 0.07, 0.045, 0.03][i] * (0.6 + r() * 0.8), p: r() * Math.PI * 2 }));
    L.seed = (r() * 1e9) >>> 0;
    if (L.r >= 30 && !L.pool) { const a = r() * Math.PI * 2, d = L.r * (0.22 + r() * 0.2); L.isle = { x: L.x + Math.cos(a) * d, z: L.z + Math.sin(a) * d, r: L.r * (0.15 + r() * 0.06) }; }
  }
  // how far the shore reaches in this direction, as a share of the lake's nominal radius
  rimAt(L, a) { let f = 1; for (const h of L.harm) f += h.a * Math.sin(h.k * a + h.p); return clamp(f, 0.62, 1.4); }
  // distance from the lake's centre, rescaled so the (irregular) shoreline sits where a circle of
  // radius L.r would: everything that used to test a circle tests this instead
  lakeDist(L, x, z) {
    const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz);
    if (d > L.r * 2.6) return d;
    return d / this.rimAt(L, Math.atan2(dz, dx)) + fbm(this.n3, x * 0.06 + 13.1, z * 0.06 - 7.7, 2) * L.r * 0.06;
  }

  // Scatter small stagnant pools through the swamp.
  addSwampPools(rng) {
    let n = 0;
    for (let i = 0; i < 1500 && n < 38; i++) {
      const x = (rng() - 0.5) * 2 * (CORE - 50), z = (rng() - 0.5) * 2 * (CORE - 50);
      if (was(z) < -400 * GROW || this.biomeAt(x, z)[SWAMP] < 0.85) continue;
      const r = 7 + rng() * 9;
      if (this.pois.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + r * 1.8 + 8)) continue;
      if (this.lakes.some((L) => Math.hypot(x - L.x, z - L.z) < (L.r + r) * 1.8 + 6)) continue;
      if (this.pathDist(x, z) < r * 1.8 + 4) continue;
      this.lakes.push({ name: null, x, z, r, murky: true, pool: true });
      n++;
    }
    for (const [x, z, r] of by([205, -610], NORTH_POOLS)) this.lakes.push({ name: null, x, z, r, murky: true, pool: true }); // (these without dice)
  }

  // ---------------- biome field ----------------
  // What lies close round a place is what always lay there: f(x, z), asked in the old measures, in place of `v`, what the larger island has
  // there; from r0 metres off it goes over into that, and is gone at r1. shore: only of those whose own coast was kept. more: metres further
  keep(x, z, v, f, shore = false, more = 0) {
    for (const q of this.kept) { if (shore && !q.shore) break; const r1 = q.r1 + more, dx = x - q.x, dz = z - q.z; if (Math.abs(dx) >= r1 || Math.abs(dz) >= r1) continue; const d = Math.hypot(dx, dz); if (d < r1) v = lerp(v, f(x - q.dx, z - q.dz), smoothstep(r1, q.r0 + more, d)); }
    return v;
  }
  // the old place of what stands here, for whatever was made up from its numbers (which window is lit, how a room is furnished)
  old(x, z) { for (const p of this.pois) if (Math.abs(x - p.x) < p.r && Math.abs(z - p.z) < p.r) return [x - p.x + p.ox, z - p.z + p.oz]; return [x, z]; }
  computeBiome(x, z, out) {
    this.oldBiome(x / GROW, was(z) / GROW, out, true); const o = this._ob || (this._ob = new Float32Array(NB));
    for (const q of this.kept) { const dx = x - q.x, dz = z - q.z; if (Math.abs(dx) >= q.r1 || Math.abs(dz) >= q.r1) continue; const k = smoothstep(q.r1, q.r0, Math.hypot(dx, dz)); if (k <= 0) continue; if (q.snow) { o.fill(0); o[SNOW] = 1; } else this.oldBiome(x - q.dx, z - q.dz, o); /* (up in the mountains: snow all round it, not the edge of the narrow belt there was) */ for (let b = 0; b < NB; b++) out[b] = lerp(out[b], o[b], k); }
    return out;
  }
  // (soft: the wide edges of the snow as it lies now, going over in drifts and patches; round a place they are as they always were)
  oldBiome(x, z, out, soft = false) {
    const wx = x + fbm(this.n4, x * 0.0028, z * 0.0028, 3) * 120;
    const wz = z + fbm(this.n4, x * 0.0028 + 51.3, z * 0.0028 - 17.9, 3) * 120;
    const ds = this._ds || (this._ds = new Float32Array(ANCHORS.length));
    let dmin = 1e9;
    for (let i = 0; i < ANCHORS.length; i++) {
      const a = ANCHORS[i];
      ds[i] = Math.hypot(wx - a[1], wz - a[2]);
      if (ds[i] < dmin) dmin = ds[i];
    }
    out.fill(0);
    let sum = 0;
    for (let i = 0; i < ANCHORS.length; i++) {
      const e = Math.exp(-(ds[i] - dmin) / 30);
      out[ANCHORS[i][0]] += e; sum += e;
    }
    // (over the wandering of the borders goes a little of the same, so that the edges of the belt are not ruled lines)
    const zz = z + (wz - z) * 0.35 + fbm(this.n4, x * 0.014 + 9.2, z * 0.014 + 4.4, 2) * (soft ? 46 : 30) + (soft ? fbm(this.n2, x * 0.05, z * 0.05, 3) * 34 : 0), polar = 1 / (1 + Math.exp((zz - SNOW_N) / (soft ? 14 : 9))), south = 1 / (1 + Math.exp((SNOW_S - zz) / (soft ? 21 : 11))), rest = south * (1 - polar);
    for (let b = 0; b < NB; b++) out[b] *= rest / sum;
    out[SNOW] += (1 - polar) * (1 - south); out[SWAMP] += polar;
    return out;
  }
  // Biome weights are sampled on a coarse grid once, then interpolated: far cheaper than the
  // warped anchor search for the hundreds of thousands of lookups world generation needs.
  buildBiomeGrid() {
    const BR = 640, BW = BR + 1;
    this.bRes = BR; this.bCs = (HALF * 2) / BR; this.bW = BW;
    const grid = (this.bGrid = new Float32Array(BW * BW * NB));
    const tmp = new Float32Array(NB);
    for (let iz = 0; iz <= BR; iz++) for (let ix = 0; ix <= BR; ix++) {
      this.computeBiome(-HALF + ix * this.bCs, -HALF + iz * this.bCs, tmp);
      grid.set(tmp, (iz * BW + ix) * NB);
    }
  }
  // How thick the grass stands here, 0 to 1 (whether or not it is being drawn: it still hides a man lying in it).
  grassAt(x, z) {
    if (!this.grassMap) return 0;
    const W = this.grassW, i = clamp(Math.round((x + HALF) / this.grassCs), 0, W - 1), j = clamp(Math.round((z + HALF) / this.grassCs), 0, W - 1);
    return this.grassMap[(j * W + i) * 4 + 3] / 255;
  }
  biomeAt(x, z, out = this._w) {
    let fx = (x + HALF) / this.bCs, fz = (z + HALF) / this.bCs;
    fx = clamp(fx, 0, this.bRes - 1e-4); fz = clamp(fz, 0, this.bRes - 1e-4);
    const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, BW = this.bW, G = this.bGrid;
    const a = (iz * BW + ix) * NB, b = a + NB, c = a + BW * NB, d = c + NB;
    for (let k = 0; k < NB; k++) {
      out[k] = (G[a + k] * (1 - tx) + G[b + k] * tx) * (1 - tz) + (G[c + k] * (1 - tx) + G[d + k] * tx) * tz;
    }
    return out;
  }
  dominantBiome(x, z) {
    const w = this.biomeAt(x, z);
    let best = 0;
    for (let b = 1; b < NB; b++) if (w[b] > w[best]) best = b;
    return best;
  }
  biomeLabel(x, z) { return BIOMES[this.dominantBiome(x, z)].label; }
  biomeId(x, z) { return BIOME_IDS[this.dominantBiome(x, z)]; }
  // Name of the place at (x,z): a named location if inside one, otherwise the region.
  locationName(x, z) {
    for (const p of this.pois) if (p.sea && Math.hypot(x - p.x, z - p.z) < p.r) return p.name;
    if (this.coastAt(x, z) < -6) return 'Open Sea';
    for (const p of this.pois) if (Math.hypot(x - p.x, z - p.z) < p.r) return p.name;
    for (const L of this.lakes) if (L.name && this.lakeDist(L, x, z) < L.r * 1.2) return L.name;
    return this.biomeLabel(x, z);
  }
  // Where a man is, as a report would put it, if that is on or in the water: '' on land, on a quay or on a jetty.
  waterName(p, P) {
    const level = this.waterLevel(p.x, p.z, p.y); if (level === -Infinity || P.groundAt(p.x, p.z, Math.max(p.y, level) + 0.5, 0.1) > level - 0.5) return '';
    if (level === SEA && this.seaAt(p.x, p.z)) { const x = p.x - AT.x; return x > SHORE - 4 && x < QUAY[1] && Math.abs(p.z - AT.z) < 72 && p.y > SEA - 12 && !inTunnel(p) ? 'Harbour canal' : inTunnel(p) ? 'Harbour tunnel' : inBerth(p) ? 'Submarine pen' : this.lab && this.lab.zone(p) ? NR.NEREID : p.y < SEA - 2 ? 'Under the sea' : 'At sea'; }
    const L = this.lakeAt(p.x, p.z); return (L && L.name) || 'In the water';
  }
  // Blended fog for the region around a point (used for per-biome atmosphere).
  fogAt(x, z, outColor) {
    const w = this.biomeAt(x, z, this._w2);
    outColor.setRGB(0, 0, 0);
    let near = 0, far = 0;
    for (let b = 0; b < NB; b++) {
      if (w[b] < 1e-3) continue;
      const B = BIOMES[b];
      outColor.r += B.cFog.r * w[b]; outColor.g += B.cFog.g * w[b]; outColor.b += B.cFog.b * w[b];
      near += B.fogNear * w[b]; far += B.fogFar * w[b];
    }
    // out at sea the air is clear, a pale blue haze along the horizon whatever lies ashore
    const sea = smoothstep(15, -45, this.coastAt(x, z));
    if (sea > 0) { outColor.lerp(this._sf || (this._sf = new THREE.Color('#cfe3f0')), sea * 0.8); near = lerp(near, 480, sea); far = lerp(far, 2600, sea); }
    return { near, far, snow: w[SNOW] * (1 - sea) };
  }

  // ---------------- terrain ----------------
  biomeHeight(b, x, z, base, u, v, broad = false) { // (u, v: the same place in the old measures, for the bounds of the belt)
    switch (b) {
      case SNOW: {
        // ridged mountains
        const f = broad ? 0.0029 : 0.0042, r = 1 - Math.abs(fbm(this.n3, x * f, z * f, 4)); // (broad: the great peaks between the places, further apart and higher)
        // (running out into foothills toward either edge of the belt, and on the headland)
        const k = 1 - Math.max(0.9 * smoothstep(SNOW_S - 95, SNOW_S - 15, v), 0.7 * smoothstep(SNOW_N + 50, SNOW_N, v), 0.7 * smoothstep(400, 500, u));
        return base * lerp(0.6, 1.2, k) + 8 * k + r * r * r * (broad ? 96 : 72) * k;
      }
      case DESERT: {
        // low dunes broken up by flat-topped mesas with steep sides
        const mesa = smoothstep(0.16, 0.22, fbm(this.n2, x * 0.0055 + 7.3, z * 0.0055 - 3.1, 3)) * 15;
        return 5 + base * 0.3 + fbm(this.n3, x * 0.011, z * 0.005, 2) * 4 + mesa;
      }
      case SWAMP: return 3.5 + base * 0.12 + fbm(this.n2, x * 0.03, z * 0.03, 2) * 1.2;
      case AUTUMN: return base * 1.15 + 2;
      default: return base;
    }
  }
  // How far inland a point lies from the waterline, in metres; less than nothing out at sea. A rounded square with bays and
  // points along it, bending out round whatever stands near.
  coastFrom(x, z, list = NOW) {
    const v = was(z), m = Math.max(Math.abs(x), Math.abs(z)), n = Math.max(Math.abs(x), Math.abs(v)); if (n < 400 * GROW) return 200;
    const d = this.lands(x, z, Math.min(this.shore(x / GROW, v / GROW) * GROW, 553 * GROW - n) + fbm(this.n4, x * 0.021 + 1.3, z * 0.021 - 6.2, 2) * 7, list);
    const k = this.keep(x, z, d, (u, v) => this.oldCoast(u, v), true); return Math.min(list === NOW && RU.built(x, z, 40) ? Math.max(k, RU.bank(x, z)) : k, HALF - 7 - m); // (always under water by the edge of the grid)
  }
  oldCoast(x, z) {
    const m = Math.max(Math.abs(x), Math.abs(z)); if (m < 400) return 200; let d = this.shore(x, z); if (x > 370 && Math.abs(z) < 140) d = shoreline(x - AT.ox + AT.x, z - AT.oz + AT.z, d);
    return this.lands(x, z, Math.min(d, 553 - m), ALL_LANDS);
  }
  // the island proper, in the old measures
  shore(x, z) {
    const ax = Math.abs(x), az = Math.abs(z), m = Math.max(ax, az); if (m < 400) return 200;
    const R = 170, qx = ax - 516 + R, qz = az - 516 + R;
    let d = R - Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - Math.min(Math.max(qx, qz), 0);
    d += fbm(this.n4, x * 0.009 + 7.7, z * 0.009 - 3.1, 3) * 26;
    for (const c of this.capes) { const b = c.r - Math.hypot(x - c.x, z - c.z), h = Math.max(14 - Math.abs(d - b), 0) / 14; d = Math.max(d, b) + h * h * 3.5; }
    return d + fbm(this.n2, x * 0.045, z * 0.045, 2) * 3;
  }
  // and the lands beyond it, each with a ragged edge of its own (d: how far inland without them)
  lands(x, z, d, list) {
    let w = null; for (const [lx, lz, r] of list) { const q = Math.hypot(x - lx, z - lz); if (q > r + 60 && d > r - q) continue; if (w === null) w = fbm(this.n4, x * 0.013 + 3.1, z * 0.013 + 8.4, 3) * 20; const b = r - q + w, h = Math.max(24 - Math.abs(d - b), 0) / 24; d = Math.max(d, b) + h * h * 6; }
    return d;
  }
  // the same, looked up
  // 1 on land, fading to 0 at the water's edge: a region's snow, birds and insects end where its land does
  ashore(x, z) { return clamp(this.coastAt(x, z) / 14, 0, 1); }
  coastAt(x, z) {
    if (Math.abs(x) < 400 * GROW && Math.abs(z) < 400 * GROW) return 200;
    const cx = clamp(x, -HALF, HALF), cz = clamp(z, -HALF, HALF), fx = Math.min((cx + HALF) / CS, RES - 1e-4), fz = Math.min((cz + HALF) / CS, RES - 1e-4);
    const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, A = this.coast, i = iz * W1 + ix;
    return (A[i] * (1 - tx) + A[i + 1] * tx) * (1 - tz) + (A[i + W1] * (1 - tx) + A[i + W1 + 1] * tx) * tz - Math.hypot(x - cx, z - cz);
  }
  // (for what is strewn about: the capes of the bunker and the mine have their own, and are left bare)
  coastWas(x, z) { return Math.hypot(x - HP.AT.x, z - HP.AT.z) < 150 || Math.hypot(x - PT.AT.x, z - PT.AT.z) < 160 ? -50 : RU.shifted(x, z) ? this.coastThen(x, z) : this.coastAt(x, z); }
  // the same as coastAt, before there was the land of the old city
  coastThen(x, z) {
    const M = this._then || (this._then = new Map()), fx = (x + HALF) / CS, fz = (z + HALF) / CS, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz, at = (i, j) => { const k = j * W1 + i; let v = M.get(k); if (v === undefined) M.set(k, (v = this.coastFrom(i * CS - HALF, j * CS - HALF, BEFORE))); return v; };
    return (at(ix, iz) * (1 - tx) + at(ix + 1, iz) * tx) * (1 - tz) + (at(ix, iz + 1) * (1 - tx) + at(ix + 1, iz + 1) * tx) * tz;
  }
  // The lie of the land, running down through a beach to the bed of the sea.
  rawHeight(x, z) {
    const d = this.coastFrom(x, z); if (d <= 0) return this.bedRoll(x, z, bedDown(-d));
    const h = this.naturalHeight(x, z);
    const up = RU.shifted(x, z) ? RU.rise(x, z) * smoothstep(2, 30, d) : 0; return up + (d > 80 ? h : lerp(beachUp(d), Math.max(h, SEA + 2.5), smoothstep(12, 80, d)));
  }
  // The bed of the sea is not a plate: hills and hollows some 20 m from one to the next, smaller humps riding on them, and
  // all of it dying away toward the beach. (y: how high it would lie without)
  bedRoll(x, z, y) {
    const d = SEA - y, k = smoothstep(1.2, 7, d); if (k <= 0) return y;
    const n = k * this.keep(x, z, this.bedNoise(x, z), (u, v) => this.bedNoise(u, v), true, 150), top = d * 0.65;
    return y + (n > 0 ? n * top / (n + top) : n); // (never near the surface)
  }
  bedNoise(x, z) { return this.n1.noise(x * 0.047 + 3.3, z * 0.047 - 8.1) * 4.4 + this.n2.noise(x * 0.115 - 5.7, z * 0.115 + 2.9) * 1.6 + this.n3.noise(x * 0.17 + 1.9, z * 0.17 + 6.4) * 0.4; }
  // pale sand on the crests, darker silt in the hollows (n: how far it stands above the lie of the bed)
  silt(n) { return clamp(1 + n * 0.13, 0.55, 1.4); }
  // The same squares go on past the edge of the height grid for as far as anyone can swim; the ones last asked for are kept.
  nodeAt(ix, iz) {
    if (ix >= 0 && ix <= RES && iz >= 0 && iz <= RES) return this.heights[iz * W1 + ix];
    const N = this.nodes || (this.nodes = { key: new Int32Array(16384), h: new Float32Array(16384) }), at = (iz & 127) * 128 + (ix & 127), key = (iz + 2048) * 8192 + ix + 2048;
    if (N.key[at] !== key) {
      const cx = clamp(ix, 0, RES), cz = clamp(iz, 0, RES), c = this.coast[cz * W1 + cx], edge = c < 0 ? bedDown(-c) : this.heights[cz * W1 + cx];
      N.key[at] = key; N.h[at] = this.dug(-HALF + ix * CS, -HALF + iz * CS, this.bedRoll(-HALF + ix * CS, -HALF + iz * CS, Math.max(SEA - 16, edge - Math.hypot(ix - cx, iz - cz) * CS * FALL)));
    }
    return N.h[at];
  }
  naturalHeight(x, z) { const w = this.biomeAt(x, z); return this.keep(x, z, this.hills(x, z, w, x / GROW, was(z) / GROW, true), (u, v) => this.hills(u, v, w, u, v)); }
  hills(x, z, w, u, v, broad = false) {
    const base = fbm(this.n1, x * 0.0045, z * 0.0045, 4) * 26 + fbm(this.n2, x * 0.018, z * 0.018, 3) * 4 + 8;
    let h = 0;
    for (let b = 0; b < NB; b++) if (w[b] > 0.002) h += w[b] * this.biomeHeight(b, x, z, base, u, v, broad);
    return h;
  }
  flatHeight(x, z) {
    let h = this.rawHeight(x, z);
    for (const p of this.flats) {
      if (Math.abs(x - p.x) >= p.r || Math.abs(z - p.z) >= p.r) continue;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < p.r) h = lerp(h, p.h, smoothstep(p.r, p.flat || p.r * 0.55, d) * (p.port ? yard(x, z) : p.mine ? PT.crag(x, z, this.coastFrom(x, z), this.crags || (this.crags = (u, v) => this.n1.noise(u, v))) : p.ruins || p.late && d > p.flat ? smoothstep(2, 26, this.coastFrom(x, z)) : 1)); // (down to the sea where that is near)
    }
    return h;
  }
  computeHeight(x, z) {
    let h = this.flatHeight(x, z);
    for (const L of this.lakes) {
      if (L.sunk || Math.abs(x - L.x) > L.r * 2.6 || Math.abs(z - L.z) > L.r * 2.6) continue;
      const d = this.lakeDist(L, x, z);
      if (d > L.r * 1.75) continue;
      // level a shelf around the shore first so the water never floats above a slope
      h = lerp(h, L.rim, smoothstep(L.r * 1.75, L.r * 1.15, d));
      h = lerp(h, L.bottom, smoothstep(L.r * 1.3, L.r * 0.4, d));
      // a hummock of an islet, just proud of the water
      if (L.isle) { const di = Math.hypot(x - L.isle.x, z - L.isle.z) + fbm(this.n3, x * 0.15, z * 0.15, 2) * L.isle.r * 0.35; h = Math.max(h, lerp(L.bottom, L.level + 0.75, smoothstep(L.isle.r * 1.6, L.isle.r * 0.3, di))); }
    }
    return this.dug(x, z, h);
  }
  // The mountains as they come out of the noise are blades with walls for sides. The ground of the snow country comes to rest
  // instead: what stands too steep slides down until it lies, and then all of it is rounded off. What was put somewhere
  // stays: the places on their levelled ground, the lakes, the shore.
  async settleSnow(at) {
    const H = this.heights, free = new Float32Array(W1 * W1), list = [], REST = 0.62;
    for (let iz = 1; iz < RES; iz++) for (let ix = 1; ix < RES; ix++) {
      const i = iz * W1 + ix, x = -HALF + ix * CS, z = -HALF + iz * CS, c = this.coast[i]; if (c < 8) continue;
      let k = smoothstep(0.02, 0.25, this.biomeAt(x, z)[SNOW]) * smoothstep(8, 34, c); if (k <= 0) continue;
      for (const p of this.pois) { const r = p.flat || p.r * 0.55, d = Math.hypot(x - p.x, z - p.z); if (d < r + 5) k *= smoothstep(r, r + 5, d); }
      for (const L of this.lakes) if (!L.sunk && Math.abs(x - L.x) < L.r * 3 && Math.abs(z - L.z) < L.r * 3) k *= smoothstep(L.r * 1.15, L.r * 1.5, this.lakeDist(L, x, z));
      if (k > 0) { free[i] = k; list.push(i); }
    }
    const N = list.length, on = Int32Array.from(list), to = new Float32Array(N), over = (d, r) => (d > r ? d - r : d < -r ? d + r : 0);
    // (the whole hillside first, in strides of 20 m, then finer and finer; and at the end the rounding)
    let done = 0; for (const [step, times] of [[8, 40], [4, 60], [2, 60], [1, 60], [0, 14]]) {
      const o = step || 1, near = [o, -o, o * W1, -o * W1], far = [o * W1 + o, o * W1 - o, o - o * W1, -o - o * W1], r = step * REST * CS;
      for (let n = 0; n < times; n++) {
        for (let q = 0; q < N; q++) {
          const i = on[q], h = H[i]; let s = 0;
          for (const k of near) { const v = H[i + k]; if (v !== undefined) s += over(v - h, r); }
          for (const k of far) { const v = H[i + k]; if (v !== undefined) s += over(v - h, r * Math.SQRT2) * 0.5; }
          to[q] = h + s * 0.16 * free[i];
        }
        for (let q = 0; q < N; q++) H[on[q]] = to[q];
        if (++done % 16 === 0) await at(done / 234);
      }
    }
  }
  // the harbour's channel and the deep berth beyond it, dug out of the bed
  dug(x, z, h) { return SK.deep(x, z) ? SK.dig(x, z, h) : NR.near(x, z) ? NR.dig(x, z, h) : x > HP.AT.x - 30 && Math.abs(z - HP.AT.z) < 70 ? HP.dig(x, z, h) : PT.near(x, z) ? PT.dig(x, z, h) : x > AT.x + 10 && Math.abs(z - AT.z) < 335 ? dredge(x, z, h, (y) => this.bedRoll(x, z, y) - y) : h; }
  // where nothing grows or swims: something is built there
  // The ship's insides: only the rooms that are seen from here, through whatever doors there are (shrike.js look). seen: null when all of her is to be drawn
  // (a wreck, or too far off to matter); inside: nothing out of doors is in the picture at all
  aboardLook(eye, cam) {
    const S = this.ship, by = !S.down && cam && SK.near(eye, 400) ? SK.look(eye, _pv.multiplyMatrices(cam.projectionMatrix, _pw.copy(cam.matrixWorld).invert()).elements) : null; this.seen = by; this.inside = !!by && !by[0]; this.sunless = this.inside && !by[SK.HALL] && !by[SK.WHEEL] && !by[SK.WAY] && !(by[SK.STAIR] && eye.y > SK.OPS); // (sunless: nor does the sun get into anything that is)
    let a = by ? 0 : -1, b = 0; if (by) for (let i = 1; i < 31; i++) if (by[i]) if (i < 16) a |= 1 << i; else b |= 1 << (i - 16); if (a === this.seenA && b === this.seenB) return; this.seenA = a; this.seenB = b;
    for (const A of this.aparts) if (A.ship) for (const c of A.list) if (c.nook && c.near !== undefined) this.show(c, c.near && this.nookOn(c));
  }
  // is a man there out of the picture, in a room of hers that is not looked into (or he out of doors, and nothing of that to be seen)?
  hid(p) { if (!this.seen) return false; if (!SK.near(p, 3)) return this.inside; const x = p.x - SK.AT.x, z = p.z - SK.AT.z; for (const [a, b] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) { const n = SK.cellAt(x + a, p.y + 1, z + b); if (n >= 0 && this.seen[n]) return false; } return true; }
  // is he down in her where no sun comes, so that his shadow need not be worked out?
  dimAt(p) { if (!this.ship || this.ship.down || !SK.near(p, 0)) return false; const n = SK.cellAt(p.x - SK.AT.x, p.y + 1, p.z - SK.AT.z); return n > 0 && !SK.kept(n); }
  // (what keeps the sun out stays in the scene for its shadow's sake: skyline.js leaves it out of the picture itself)
  nookOn(c) { return this.ship.down ? SK.kept(c.nook) : !this.seen || !!this.seen[c.nook] || SK.sunlit(c.nook); }
  nookOut(c) { return !!this.seen && !this.seen[c.nook]; }
  show(c, on) { c.obj.visible = on; c.on = on; if (on) { if (!c.obj.parent) this.scene.add(c.obj); } else if (c.obj.parent) this.scene.remove(c.obj); }
  // the old city, which no army will shell: within m metres of it
  spared(x, z, m = 0) { return RU.built(x, z, m); }
  covered(x, z) { return RU.built(x, z) || PT.built(x, z) || HP.built(x, z) || NR.built(x, z) || SK.built(x, z) || (x > AT.x + 10 && builtOver(x, z)); }
  // what a man on foot stands on there: a bridge or a deck over the water (decks: filled in by who builds them), or the ground
  // (y: about how high he is. Under a deck that has rooms below it, that is the floor of those)
  floorAt(x, z, y) { if (this.decks) for (const d of this.decks) if (x > d.minX && x < d.maxX && z > d.minZ && z < d.maxZ) { if (d.under && y < d.y - 0.9 && !(d.solid && this.inPit(x, z, y))) continue; const a = this.dents && !d.under ? this.craters.over(x, z, d.y) : d.y, b = this.pits ? this.scars.over(x, z, d.y) : d.y; return Math.min(a, b) < d.y ? Math.min(a, b) : Math.max(a, b); } return this.heightAt(x, z); }
  // is it dark there? By night, out of doors; and down in the bunker whenever its power is cut
  dim(p, g) { if (!this.below(p)) return !!(g.tod && g.tod.night); if (NR.below(p.x, p.y, p.z)) return (this.station || (this.station = this.pois.find((q) => q.lab))).power === false; return (this.vault || (this.vault = this.pois.find((q) => q.deep))).power === false; }
  // in the bunker (hollow.js), and how far a sound has to go from one place to another: through a metre of concrete it is as if from much further off
  dark(p, g) { return this.dim(p, g) || (this.below(p) && this.rooms.out(p)); } // is there nothing to see by there but what lamps a man brings: by night in the open; far underground with the power cut, or that room's lamps shot out
  below(p) { return HP.below(p.x, p.y, p.z) || NR.below(p.x, p.y, p.z); }
  walled(a, b) { const i = this.below(a); return i !== this.below(b) && (HP.shutIn(i ? a : b) || NR.shutIn(i ? a : b)); } // (one of them down there, well away from the ways in and out, and the other not)
  earshot(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * (this.below(a) !== this.below(b) ? 2.3 : NR.below(a.x, a.y, a.z) && NR.floorOf(a.y) !== NR.floorOf(b.y) || SK.near(a, 0) && SK.near(b, 0) && SK.deckOf(a.y) !== SK.deckOf(b.y) ? 1.7 : 1); } // (or from one floor of the station, or one deck of the ship, to another)
  // terrain colour (linear RGB) interpolated from the vertex colour grid
  colorAt(x, z, out) {
    let fx = (x + HALF) / CS, fz = (z + HALF) / CS;
    fx = clamp(fx, 0, RES - 1e-4); fz = clamp(fz, 0, RES - 1e-4);
    const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, A = this.colors;
    const a = (iz * W1 + ix) * 3, b = a + 3, c = a + W1 * 3, d = c + 3;
    const f = (k) => (A[a + k] * (1 - tx) + A[b + k] * tx) * (1 - tz) + (A[c + k] * (1 - tx) + A[d + k] * tx) * tz;
    return out.setRGB(f(0), f(1), f(2));
  }
  // the ground, or the yard over the bunker for who is up there (y): what is laid out along the ground follows that, not the bunker's floor
  landAt(x, z, y) { if (this.decks) for (const d of this.decks) if (d.under && x > d.minX && x < d.maxX && z > d.minZ && z < d.maxZ && (y > d.y - 0.9 || d.solid && this.inPit(x, z, y))) return d.y; return this.heightAt(x, z); }
  heightAt(x, z) {
    if (x < -HALF || x > HALF || z < -HALF || z > HALF) { // out past the grid: the bed of the sea, going on down
      const gx = (x + HALF) / CS, gz = (z + HALF) / CS, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, p = this.nodeAt(i + 1, j), q = this.nodeAt(i, j + 1);
      if (u + v <= 1) { const o = this.nodeAt(i, j); return o + (p - o) * u + (q - o) * v; }
      const o = this.nodeAt(i + 1, j + 1); return o + (q - o) * (1 - u) + (p - o) * (1 - v);
    }
    let fx = (x + HALF) / CS, fz = (z + HALF) / CS;
    if (fx < 0) fx = 0; else if (fx > RES - 1e-4) fx = RES - 1e-4;
    if (fz < 0) fz = 0; else if (fz > RES - 1e-4) fz = RES - 1e-4;
    const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz;
    const H = this.heights, i = iz * W1 + ix; if (this.dents) { const q = this.dents.get(i); if (q) return this.craters.height(q, tx, tz); } // (blown up there: craters.js)
    const h00 = H[i], h10 = H[i + 1], h01 = H[i + W1], h11 = H[i + W1 + 1];
    if (athwart(h00, h10, h01, h11, ix * CS - HALF, iz * CS - HALF)) return tx > tz ? h00 + (h10 - h00) * tx + (h11 - h10) * tz : h00 + (h11 - h01) * tx + (h01 - h00) * tz;
    if (tx + tz <= 1) return h00 + (h10 - h00) * tx + (h01 - h00) * tz;
    return h11 + (h01 - h11) * (1 - tx) + (h10 - h11) * (1 - tz);
  }
  // Ground cut so steep there that nobody walks up it (physics.js, nav.js): only where men have dug
  cut(x, z) { return PT.near(x, z, 1) && !this.cratered(x, z); } // (a crater is always walked out of)
  inPit(x, z, y) { if (!this.pits) return false; const b = this.scars.over(x, z, -1e9); return b > -1e8 && y > b - 0.9; }
  // is that spot in a crater; and how high the ground was there before (feet: how high he stands who asks)
  cratered(x, z) { return !!this.dents && this.craters.inside(x, z) || !!this.pits && this.scars.inside(x, z); }
  brim(x, z, feet) { return Math.max(this.dents ? this.craters.brim(x, z, feet) : -1e9, this.pits ? this.scars.brim(x, z, feet) : -1e9); }
  normalAt(x, z, out) {
    const e = 0.6;
    const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
    const hz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    return out.set(-hx, 2 * e, -hz).normalize();
  }
  forestDensity(x, z) {
    const n = fbm(this.n2, x * 0.007 + 31.7, z * 0.007 - 12.3, 3);
    return clamp(0.25 + smoothstep(-0.15, 0.3, n) * 0.75, 0, 1);
  }

  buildPaths() {
    // link every location to its two nearest neighbours
    const P = this.pois.filter((p) => !p.late), seen = new Set();
    this.paths = []; this.roads = [];
    const add = (ax, az, bx, bz) => this.paths.push([ax, az, bx, bz, Math.min(ax, bx) - 5, Math.max(ax, bx) + 5, Math.min(az, bz) - 5, Math.max(az, bz) + 5]);
    P.forEach((a, i) => {
      const near = P.map((b, j) => [j, Math.hypot(a.ox - b.ox, a.oz - b.oz)]).filter(([j]) => j !== i).sort((u, v) => u[1] - v[1]).slice(0, 2);
      for (const [j] of near) {
        const key = Math.min(i, j) + ':' + Math.max(i, j);
        if (seen.has(key)) continue;
        seen.add(key);
        const b = P[j], [ax, az] = this.gateToward(a, b), [bx, bz] = this.gateToward(b, a);
        this.roads.push({ a, b, pts: [[ax, az], [bx, bz]] });
        add(ax, az, bx, bz);
      }
    });
    { // the harbour's own road, inland to the depot
      const a = P.find((p) => p.port), b = P.find((p) => p.name === 'Timberline Depot'); if (a && b) { const [ax, az] = this.gateToward(a, b), [bx, bz] = this.gateToward(b, a); this.roads.push({ a, b, pts: [[ax, az], [bx, bz]] }); add(ax, az, bx, bz); }
    }
    { // the air base's road, and the tracks to the friendly posts (no road of theirs: W.roads is what the enemy drives and walks along)
      const L = this.pois.filter((p) => p.late && !p.sea), open = P.filter((p) => p.type !== 'base');
      for (const a of L) { const n = this.paths.length, b = open.reduce((u, v) => (Math.hypot(v.ox - a.ox, v.oz - a.oz) < Math.hypot(u.ox - a.ox, u.oz - a.oz) ? v : u)), [ax, az] = this.gateToward(a, b); if (!a.friendly) this.roads.push({ a, b, pts: [[ax, az], [b.x, b.z]] }); add(ax, az, b.x, b.z); if (a.fresh) this.paths[n].fresh = true; }
    }
    for (const p of this.pois) if (p.gates) for (const s of p.gates) { add(p.x, p.z, p.x + [p.half + 1, -p.half - 1, 0, 0][s], p.z + [0, 0, p.half + 1, -p.half - 1][s]); if (p.fresh) this.paths[this.paths.length - 1].fresh = true; }
    // bucket segments into a coarse grid; a lookup then only tests the few nearby ones
    this.pathCells = new Map();
    for (const seg of this.paths) {
      for (let cx = Math.floor(seg[4] / 32); cx <= Math.floor(seg[5] / 32); cx++) for (let cz = Math.floor(seg[6] / 32); cz <= Math.floor(seg[7] / 32); cz++) {
        const k = cx * 4096 + cz;
        let l = this.pathCells.get(k);
        if (!l) this.pathCells.set(k, (l = []));
        l.push(seg);
      }
    }
  }
  // Where the road from a towards b leaves a: the middle of one side for a walled base.
  gateToward(a, b) {
    if (a.type !== 'base' && a.type !== 'cp') return [a.x, a.z];
    const dx = b.ox - a.ox, dz = b.oz - a.oz, s = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 0 : 1) : dz > 0 ? 2 : 3; // (in the old measures, so that its gates stay where they were)
    (a.gates || (a.gates = new Set())).add(s);
    return [a.x + [a.half + 2, -a.half - 2, 0, 0][s], a.z + [0, 0, a.half + 2, -a.half - 2][s]];
  }
  inBase(x, z, m = 0) { for (const p of this.pois) if (p.half && Math.abs(x - p.x) < p.half + m && Math.abs(z - p.z) < p.half + m) return p; return null; }
  // the friendly post that stands here, or within m metres of here
  friendly(x, z, m = 0) { for (const p of this.pois) if (p.friendly && Math.abs(x - p.x) < p.half + m && Math.abs(z - p.z) < p.half + m) return p; return null; }
  // Somewhere on the island, for whatever is strewn over it: in the square, or now and then on one of the lands outside it. m: how far in from its edge
  spot(rng, m) { const a = rng(), b = rng(), c = rng(); if (c > 0.17) return [(a - 0.5) * 2 * (CORE - m), north((b - 0.5) * 2 * (CORE - m))]; const L = LAND_BOX[c < 0.115 ? 0 : c < 0.143 ? 1 : 2]; return [L[0] + a * (L[1] - L[0]), L[2] + b * (L[3] - L[2])]; }
  gatesOf(p) { return p.gates || (p.gates = new Set([0])); }
  // distance to the nearest path; anything over ~5 m away just reports "far"
  // (dealing: how far it was before the last place had a road, see isClear)
  nearPath(x, z, r) { return this.pathDist(x, z) < r && (!this.dealing || this.pathDist(x, z, true) < r); }
  pathDist(x, z, before = false) {
    let best = 1e9;
    const list = this.pathCells.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32));
    if (!list) return 1e3;
    for (const s of list) {
      const [ax, az, bx, bz, x0, x1, z0, z1] = s; if (before && s.fresh) continue;
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
      const t = clamp(((x - ax) * vx + (z - az) * vz) / l2, 0, 1);
      const dx = x - (ax + vx * t), dz = z - (az + vz * t);
      const d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
  lakeAt(x, z, m = 1.1, sunk = false) {
    for (const L of this.lakes) if ((sunk || !L.sunk) && Math.abs(x - L.x) < L.r * 2.6 && Math.abs(z - L.z) < L.r * 2.6 && this.lakeDist(L, x, z) < L.r * m) return L;
    return null;
  }
  inWater(x, z, y) {
    if (this.lab && y !== undefined) { const l = this.lab.level(x, z, y); if (l !== undefined) return y < l - 0.2; }
    if (this.seaAt(x, z)) return y < SEA - 0.2;
    const L = this.lakeAt(x, z);
    return !!L && y < L.level - 0.2;
  }
  seaAt(x, z) { return (x < -430 * GROW || x > 430 * GROW || z < -430 * GROW || z > 430 * GROW) && this.coastAt(x, z) < 5; }
  // how deep the water is here, from its surface to the ground (0 or less: none)
  depthAt(x, z) { return this.waterLevel(x, z) - this.heightAt(x, z); }
  groundTint(x, z) {
    const c = this._gt || (this._gt = new THREE.Color());
    this.terrainColor(x, z, this.heightAt(x, z), 0, c);
    return c.getHex();
  }
  // (y: about how high. There is a place under the sea with air in it, and water of its own height: lab.js)
  // the ground there, or the water over it
  topAt(x, z) { return Math.max(this.heightAt(x, z), this.waterLevel(x, z)); }
  waterLevel(x, z, y) {
    if (this.lab && y !== undefined) { const l = this.lab.level(x, z, y); if (l !== undefined) return l; }
    if (this.seaAt(x, z)) return SEA;
    const L = this.lakeAt(x, z);
    return L ? L.level : -Infinity;
  }

  terrainColor(x, z, h, slope, out, cell = -1) {
    const w = this.biomeAt(x, z, this._w2);
    const n = fbm(this.n3, x * 0.03, z * 0.03, 2);
    const fd = this.forestDensity(x, z);
    const t = this._tc || (this._tc = new THREE.Color());
    const rock = this._rc || (this._rc = new THREE.Color()), path = this._pc || (this._pc = new THREE.Color()), shore = this._sc || (this._sc = new THREE.Color());
    let shoreWet = 0; out.setRGB(0, 0, 0); rock.setRGB(0, 0, 0); path.setRGB(0, 0, 0); shore.setRGB(0, 0, 0);
    // what lies here, for the scans the ground is drawn with: grass, fallen leaves, soil, sand, snow
    const S = this._lie || (this._lie = new Float32Array(5)), lie = (n, k) => { for (let i = 0; i < 5; i++) S[i] *= 1 - k; S[n] += k; };
    const wood = smoothstep(0.35, 0.95, fd), dry = clamp(0.5 - n * 1.6, 0, 1);
    S[0] = w[FOREST] * (1 - 0.45 * wood - 0.25 * dry) + w[AUTUMN] * (0.5 - 0.35 * wood) + w[SWAMP] * 0.5;
    S[1] = w[AUTUMN] * (0.35 + 0.45 * wood) + w[FOREST] * 0.18 * wood;
    S[2] = w[FOREST] * (0.27 * wood + 0.25 * dry) + w[AUTUMN] * (0.15 - 0.1 * wood) + w[SWAMP] * 0.5;
    S[3] = w[DESERT]; S[4] = w[SNOW];
    for (let b = 0; b < NB; b++) {
      const k = w[b];
      if (k < 0.002) continue;
      const B = BIOMES[b];
      t.copy(B.cA).lerp(B.cB, clamp(0.5 + n * 1.4, 0, 1));
      t.lerp(B.cC, (b === FOREST || b === AUTUMN ? smoothstep(0.45, 1, fd) * 0.55 : clamp(0.45 - n, 0, 1) * 0.45));
      out.r += t.r * k; out.g += t.g * k; out.b += t.b * k;
      rock.r += B.cRock.r * k; rock.g += B.cRock.g * k; rock.b += B.cRock.b * k;
      path.r += B.cPath.r * k; path.g += B.cPath.g * k; path.b += B.cPath.b * k;
      shore.r += B.cShore.r * k; shore.g += B.cShore.g * k; shore.b += B.cShore.b * k;
    }
    for (const p of this.pois) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d > p.r || p.sea) continue;
      if ((p.type === 'camp' || p.type === 'yard') && d < p.r * 0.6) { const k = smoothstep(p.r * 0.6, p.r * 0.3, d); out.lerp(path, k * 0.55); lie(w[DESERT] > 0.5 ? 3 : 2, k * 0.8 * (1 - w[SNOW])); }
      if (p.type === 'base' || p.type === 'cp') {
        const m = Math.max(Math.abs(x - p.x), Math.abs(z - p.z)), k = smoothstep(p.half + 5, p.half - 1, m);
        if (p.ruins) { const q = k * clamp(0.5 + n * 1.3, 0, 0.9); out.lerp(path, q); lie(2, q * 0.7); } // (trodden earth between the walls, thin grass where nobody walks)
        else if (k > 0) { out.lerp(this.cGravel, k * (w[SNOW] > 0.5 ? 0.55 : 0.95) * clamp(0.95 + n * 0.5, 0, 1)); lie(w[DESERT] > 0.5 ? 3 : 2, k * (w[SNOW] > 0.5 ? 0.45 : 1)); }
      }
      if (p.type === 'farm') {
        const fx = x - (p.x - 28), fz = z - (p.z - 8);
        if (Math.abs(fx) < 14 && Math.abs(fz) < 16) { const furrow = Math.sin(x * 1.6) > 0; out.lerp(furrow ? this.cMud : this.cGrassDark, 0.75); lie(furrow ? 2 : 0, 0.9); }
      }
    }
    // wet, muddy patches in the swamp
    if (w[SWAMP] > 0.2) {
      const m = fbm(this.n2, x * 0.045 + 9.1, z * 0.045 - 3.7, 2);
      out.lerp(this.cMud, smoothstep(-0.02, -0.28, m) * w[SWAMP] * 0.75); lie(2, smoothstep(-0.02, -0.28, m) * w[SWAMP] * 0.9);
    }
    const pd = this.pathDist(x, z);
    if (cell >= 0) this.pathD[cell] = pd;
    if (pd < 3.6) { const k = smoothstep(3.6, 1.6, pd); out.lerp(path, k * 0.85); lie(w[DESERT] > 0.5 ? 3 : 2, k * (1 - 0.7 * w[SNOW])); }
    // the beach: sand from the bottom of the slope out under the water, its upper edge ragged where the grass comes down to it
    const cd = this.coastAt(x, z);
    if (cd < 30) {
      const sandy = smoothstep(24 + n * 14, 11 + n * 10, cd), sand = this._bs || (this._bs = new THREE.Color().fromArray(LIE_MEAN[3]).multiplyScalar(1.25));
      out.lerp(sand, sandy * 0.92); lie(3, sandy); shoreWet = sandy * smoothstep(SEA + 0.4, SEA + 0.05, h);
      rock.lerp(t.set('#6f6a60'), sandy * 0.5);
    }
    for (const L of this.lakes) {
      if (L.sunk || Math.abs(x - L.x) > L.r * 2.6 || Math.abs(z - L.z) > L.r * 2.6) continue;
      const ld = this.lakeDist(L, x, z);
      if (ld > L.r * 1.2) continue;
      // a ragged strip of bare bank where the water rises and falls: mud and gravel, darker where
      // it is wet, narrow in some places and wider in others, with the grass running down to it
      const rag = fbm(this.n2, x * 0.11 + 4.4, z * 0.11, 2), isle = L.isle ? smoothstep(L.isle.r * 1.15, L.isle.r * 0.7, Math.hypot(x - L.isle.x, z - L.isle.z)) : 0;
      const bank = (1 - isle) * smoothstep(L.r * (1.0 + rag * 0.06), L.r * 0.93, ld);
      out.lerp(L.murky ? this.cMud : (this._bk || (this._bk = new THREE.Color())).copy(shore).lerp(this.cMud, 0.45), bank * clamp(0.35 + 0.35 * rag, 0.1, 0.7));
      out.lerp(this.cMud, (1 - isle) * smoothstep(L.r * 0.96, L.r * 0.88, ld) * 0.6);
      lie(L.murky ? 2 : 3, (1 - isle) * smoothstep(L.r * (1.1 + rag * 0.1), L.r * 1.0, ld) * (1 - 0.8 * w[SNOW]));
      if (h < L.level) out.lerp(this.cMud, 0.4 * (1 - isle));
    }
    // the palette, drawn toward the scans' own natural colours: olives and browns, not paint-box greens
    { let r = 0, g = 0, b = 0, k = 0; for (let i = 0; i < 4; i++) { const m = LIE_MEAN[i], q = S[i]; r += m[0] * q; g += m[1] * q; b += m[2] * q; k += q; }
      if (k > 0.01) { t.setRGB(r / k, g / k, b / k); out.lerp(t, 0.55 * Math.min(1, k)); } }
    out.lerp(rock, smoothstep(0.55, 0.95, slope));
    if (PT.near(x, z) && h < PT.TOP - 0.3) { const q = PT.bed(h, n, slope); out.lerp(rock.set(q.a).lerp(t.set(q.b), q.t), q.k); const m = h < PT.TOP - 19 ? PT.stained(x, z) : 0; if (m > 0) out.lerp(t.set('#4e3020'), m * 0.7); } // (the beds of rock the mine is cut through; the red mud round the pool)
    if (cd < 0) out.multiplyScalar(this.silt(h - bedDown(-cd)));
    if (shoreWet > 0) out.multiplyScalar(1 - 0.42 * shoreWet); // sand the waves have just been over
    return out;
  }

  // The colours of the ground from afar: what the surfaces laid over it (see mat below) come to when they are too far off to be made out
  farColors(col, nrm, lies) {
    const out = col.slice(), n = W1 * W1; for (let i = 0; i < n; i++) {
      const L = i * 4, snowy = Math.max(0, 1 - (lies[L] + lies[L + 1] + lies[L + 2] + lies[L + 3]) / 255), steep = 1 - smoothstep(0.60, 0.74 + 0.14 * snowy, nrm[i * 3 + 1]); if (steep <= 0) continue;
      const bare = steep * snowy; const s = Math.sin(i * 12.9898) * 43758.5453, r = s - Math.floor(s), k1 = snowy > 0.5 && r > 0.86 ? 0.45 : 1, l = 0.8 + 0.4 * r; [0.1, 0.092, 0.085].forEach((v, k) => { out[i * 3 + k] = lerp(out[i * 3 + k], v, bare * k1) * lerp(1, l, steep); }); // (rough, and here and there a streak of snow)
    }
    return out;
  }
  // The terrain is split into tiles so the GPU can skip the ones out of view. Normals come
  // from the shared height grid, so tile borders shade seamlessly.
  buildTerrain() {
    const H = this.heights, c = new THREE.Color();
    const isle = this.isle, had = (k, make) => (isle ? isle.get(k) : make()); this.pathD = isle ? null : new Float32Array(W1 * W1); // (only for sowing the grass)
    const col = had('colors', () => new Float32Array(W1 * W1 * 3)), nrm = isle ? null : new Float32Array(W1 * W1 * 3), lies = had('lies', () => new Uint8Array(W1 * W1 * 4));
    const hAt = (ix, iz) => H[clamp(iz, 0, RES) * W1 + clamp(ix, 0, RES)];
    // which way the ground faces at a node (and `fall`: how steep it is), worked out whenever it is asked for
    const up = [0, 1, 0]; let fall = 0; const lay = (ix, iz) => {
      const i = iz * W1 + ix, x = -HALF + ix * CS, z = -HALF + iz * CS;
      let hx = (hAt(ix + 1, iz) - hAt(ix - 1, iz)) / (2 * CS), hz = (hAt(ix, iz + 1) - hAt(ix, iz - 1)) / (2 * CS);
      if (walled(x, z)) { // at the foot of the harbour's walls, or their top: the lie of the ground on this side of them only, or the flat bottom is drawn as a cliff
        const own = (a, b) => (Math.max(Math.abs(a), Math.abs(b)) > 6 ? (Math.abs(a) < Math.abs(b) ? a : b) / CS : (a + b) / (2 * CS));
        hx = own(hAt(ix + 1, iz) - H[i], H[i] - hAt(ix - 1, iz)); hz = own(hAt(ix, iz + 1) - H[i], H[i] - hAt(ix, iz - 1));
      }
      const l = Math.hypot(hx, 1, hz); up[0] = -hx / l; up[1] = 1 / l; up[2] = -hz / l; fall = Math.hypot(hx, hz); return up;
    };
    if (!isle) for (let iz = 0; iz <= RES; iz++) for (let ix = 0; ix <= RES; ix++) {
      const i = iz * W1 + ix; nrm.set(lay(ix, iz), i * 3); this.terrainColor(-HALF + ix * CS, -HALF + iz * CS, H[i], fall, c, i);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      for (let k = 0; k < 4; k++) lies[i * 4 + k] = clamp(this._lie[k], 0, 1) * 255; // (what is left over is snow)
    }
    this.lieAt = lies; this.colors = col; // reused by the HUD map
    this.uDive = { value: new THREE.Vector4() }; // under water (underwater.js): on, the level, the light, the time
    const mat = (this.groundMat = new THREE.MeshLambertMaterial({ vertexColors: true }));
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uDive = this.uDive;
      // The two things that lie thickest here (grass, leaves, soil, sand, snow), the higher parts of one showing
      // through the other along a ragged edge; rock on the steep parts, seen from the side so it never stretches.
      sh.uniforms.uNoise = { value: noiseMap }; sh.uniforms.uTime = this.skyUniforms.uTime; sh.uniforms.uCold = COLD; surfUniforms(sh);
      sh.vertexShader = 'attribute vec4 lie; varying mediump vec4 vLie;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLie = lie;');
      sh.fragmentShader = 'uniform sampler2D uNoise; uniform float uTime, uCold; uniform vec4 uDive; varying mediump vec4 vLie;\n' + OWN_GLSL + GUST_GLSL + SURF_GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        ${OWN_AT('vOp', 'vOn')}
        vec3 patch3 = texture2D(uNoise, vOp.xz * 0.043).rgb; float broad = texture2D(uNoise, vOp.xz * 0.0113).r;
        // the thickest (A) and the next (B): how much of it, and which scan. (Kept out of an array: picking from one by number is slow.)
        float w0 = vLie.x, w1 = vLie.y, w2 = vLie.z, w3 = vLie.w, snowy = max(0.0, 1.0 - dot(vLie, vec4(1.0)));
        w0 *= 0.55 + patch3.r * 0.9; w1 *= 1.45 - patch3.r * 0.9; w2 *= 0.6 + broad * 0.8;
        vec2 A = vec2(w0, 0.0), B = vec2(w1, 1.0); if (w1 > w0) { A = B; B = vec2(w0, 0.0); }
        if (w2 > A.x) { B = A; A = vec2(w2, 2.0); } else if (w2 > B.x) B = vec2(w2, 2.0);
        if (w3 > A.x) { B = A; A = vec2(w3, 3.0); } else if (w3 > B.x) B = vec2(w3, 3.0);
        if (snowy > A.x) { B = A; A = vec2(snowy, ${LAY.snow}.0); } else if (snowy > B.x) B = vec2(snowy, ${LAY.snow}.0);
        vec2 gq = vOp.xz * 0.42; float la = A.y, lb = B.y;
        // (the second is only looked at where it could show through)
        vec3 ra = surfR(gq, la), rb = ra, gc = surfC(gq, la); float t = 0.0, lead = A.x + ra.z * 0.4; vec2 gdx = dFdx(gq), gdy = dFdy(gq);
        if (B.x + 0.4 - lead > -0.12) {
          rb = textureGrad(uSN, vec3(gq, lb), gdx, gdy).rgb; rb.xy = rb.xy * 2.0 - 1.0; t = smoothstep(-0.12, 0.12, (B.x + rb.z * 0.4 * step(0.02, B.x)) - lead);
          if (t > 0.0) gc = mix(gc, textureGrad(uSA, vec3(gq, lb), gdx, gdy).rgb * ${(1 / SURF_MEAN).toFixed(4)}, t);
        }
        // the same again five times larger and turned, so the eye finds no repeat
        gc *= 0.45 + 0.55 * surfC(vec2(vOp.x * 0.8 - vOp.z * 0.6, vOp.x * 0.6 + vOp.z * 0.8) * 0.081, la).g;
        vec3 gr = mix(ra, rb, t), dn = vec3(gr.x, 0.0, gr.y) * 1.25;
        // rock where it is too steep for anything to lie, sooner where the ground is worn
        // (fN: the way this very face lies. At the edge of a cliff the smoothed one still says flat, and what lies flat was smeared down it)
        vec3 fN = abs(normalize(cross(dFdx(vOp), dFdy(vOp)))); float steep = 1.0 - smoothstep(0.60, 0.74 + 0.14 * snowy, min(vOn.y, fN.y + 0.16) + (patch3.r - 0.5) * 0.22 + (gr.z - 0.5) * 0.08);
        vec2 sq = vec2(fN.x > fN.z ? vOp.z : vOp.x, vOp.y) * 0.27 + vec2(0.3 * sin(vOp.y * 0.37 + vOp.x * 0.05), 0.7 * sin(vOp.x * 0.113 + vOp.z * 0.09) + 0.35 * sin(vOp.z * 0.17 - vOp.x * 0.14)), dqx = dFdx(sq), dqy = dFdy(sq);
        if (steep > 0.0) {
          float xs = step(fN.z, fN.x); // (its beds rise and dip a little, or the same stones stand in rows along a cliff)
          vec3 rc = textureGrad(uSA, vec3(sq, ${LAY.rock}.0), dqx, dqy).rgb * 3.3333; rc *= 0.5 + 0.5 * textureGrad(uSA, vec3(sq * 0.23 + 0.4, ${LAY.rock}.0), dqx * 0.23, dqy * 0.23).g * 3.3333;
          vec3 rr = textureGrad(uSN, vec3(sq, ${LAY.rock}.0), dqx, dqy).rgb;
                    float bare = mix(steep, smoothstep(0.66, 0.74, steep + (0.5 - rr.z) * 0.35 + (patch3.r - 0.5) * 0.9), smoothstep(0.15, 0.5, snowy));
          gc = mix(gc, rc, bare); dn = mix(dn, (mix(vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), xs) * (rr.x * 2.0 - 1.0) + vec3(0.0, 1.0, 0.0) * (rr.y * 2.0 - 1.0)) * 1.7, bare);
          // in the mountains the snow holds on every ledge and the bare rock breaks through dark between
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.092, 0.085), bare * snowy);
        }
        diffuseColor.rgb *= gc * (0.86 + broad * 0.32) * (1.0 - uCold * snowy);
        float gw = w0 * (1.0 - steep); if (gw > 0.0) diffuseColor.rgb *= 1.0 + 0.17 * gust(vOp.xz, uTime) * gw; // gusts rolling over the grassland, the blades showing their pale side
        if (uDive.x > 0.0) { // light gathered by the waves into a net that plays over the bottom
          float dp = uDive.y - vOp.y, na = texture2D(uNoise, vOp.xz * 0.075 + uDive.w * 0.011).r - texture2D(uNoise, vOp.zx * 0.083 - uDive.w * 0.013).r, nb = texture2D(uNoise, vOp.zx * 0.14 + uDive.w * 0.016).r - texture2D(uNoise, vOp.xz * 0.15 - uDive.w * 0.014).r;
          diffuseColor.rgb *= 1.0 + step(0.0, dp) * uDive.z * exp(-max(dp, 0.0) * 0.13) * ((1.0 - smoothstep(0.0, 0.07, abs(na))) * 0.75 + (1.0 - smoothstep(0.0, 0.06, abs(nb))) * 0.5 - 0.2);
        }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + mat3(viewMatrix) * dn);`);
    };
    const T1 = TILE + 1, half = (TILE * CS) / 2, SIG = { arrays: [[0, 3], [0, 3], [0, 3], [5, 4]], attrs: [['position', 0, 3, 0, false], ['color', 1, 3, 0, false], ['normal', 2, 3, 0, false], ['lie', 3, 4, 0, true]] };
    // its triangles, but for the squares that a crater has taken the place of
    const squares = (tx, tz) => {
      const idx = new Uint16Array(TILE * TILE * 6), D = this.dents; let k = 0;
      for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) {
        const a = j * T1 + i, b = a + T1, cc = b + 1, d = a + 1, g = (tz + j) * W1 + tx + i; if (D && D.has(g)) { k += 6; continue; }
        if (athwart(H[g], H[g + 1], H[g + W1], H[g + W1 + 1], -HALF + (tx + i) * CS, -HALF + (tz + j) * CS)) { idx[k++] = a; idx[k++] = b; idx[k++] = cc; idx[k++] = a; idx[k++] = cc; idx[k++] = d; continue; }
        idx[k++] = a; idx[k++] = b; idx[k++] = d;
        idx[k++] = b; idx[k++] = cc; idx[k++] = d;
      }
      return idx;
    };
    const tiles = new Map(); this.craters = new Craters(this, { col, lay, lies, W1, CS, HALF }); this.scars = new Craters(this, { col, lay, lies, W1, CS, HALF }, true); HP.bowl.at = (x, z) => (this.pits ? this.scars.over(x, z, -1e9) : -1e9);
    this.tileOf = (key) => tiles.get(Math.floor(Math.floor(key / W1) / TILE) * 1000 + Math.floor((key % W1) / TILE)); this.tileAt = (x, z) => this.tileOf(clamp(Math.floor((z + HALF) / CS), 0, RES - 1) * W1 + clamp(Math.floor((x + HALF) / CS), 0, RES - 1));
    this.recut = (t, keys) => { const I = t.geo.index; if (!I || t.geo.userData.off) return; I.array = squares(t.tx, t.tz); for (const k of keys) I.addUpdateRange(((Math.floor(k / W1) - t.tz) * TILE + (k % W1) - t.tx) * 6, 6); I.needsUpdate = true; }; // (or it is laid out so when he comes near)
    const tile = (tx, tz) => {
      const pos = new Float32Array(T1 * T1 * 3), tc = new Float32Array(T1 * T1 * 3), tn = new Float32Array(T1 * T1 * 3), tl = new Uint8Array(T1 * T1 * 4);
      for (let j = 0; j <= TILE; j++) for (let i = 0; i <= TILE; i++) {
        const gi = (tz + j) * W1 + (tx + i), li = j * T1 + i;
        pos[li * 3] = -HALF + (tx + i) * CS; pos[li * 3 + 1] = H[gi]; pos[li * 3 + 2] = -HALF + (tz + j) * CS;
        const n = lay(tx + i, tz + j); for (let k = 0; k < 3; k++) { tc[li * 3 + k] = col[gi * 3 + k]; tn[li * 3 + k] = n[k]; }
        for (let k = 0; k < 4; k++) tl[li * 4 + k] = lies[gi * 4 + k];
      }
      return [[pos, tc, tn, tl], squares(tx, tz)];
    };
    for (let tz = 0; tz < RES; tz += TILE) for (let tx = 0; tx < RES; tx += TILE) {
      const geo = new THREE.BufferGeometry(), at = { x: -HALF + tx * CS + half, z: -HALF + tz * CS + half, r: half * 1.42, side: true }; tiles.set(tz / TILE * 1000 + tx / TILE, { geo, tx, tz, x: at.x, z: at.z });
      if (isle) { // (its corners are laid out when he comes near)
        let lo = 1e9, hi = -1e9; for (let j = 0; j <= TILE; j++) for (let i = 0; i <= TILE; i++) { const h = H[(tz + j) * W1 + tx + i]; if (h < lo) lo = h; if (h > hi) hi = h; }
        geo.boundingBox = new THREE.Box3(new THREE.Vector3(at.x - half, lo, at.z - half), new THREE.Vector3(at.x + half, hi, at.z + half)); geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
        const m = isle.stand(geo, mat, SIG, at, () => tile(tx, tz)).obj; m.receiveShadow = true; m.renderOrder = 20; continue;
      }
      const [[pos, tc, tn, tl], idx] = tile(tx, tz);
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(tc, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(tn, 3));
      geo.setAttribute('lie', new THREE.BufferAttribute(tl, 4, true));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true; mesh.renderOrder = 20; // after what stands on it, which hides much of it
      this.scene.add(mesh);
      this.cull(mesh, at.x, at.z, at.r).side = true;
    }
    if (!isle) this.horizon.ground(H, this.farColors(col, nrm, lies), nrm, W1, CS, SEA);

    // the bed of the sea past the edge of the grid, for as far out as it can still be made out through the water
    const OUT = [0, 5, 15, 35], K = OUT.length; this.strips = [];
    for (const [ex, ez] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = W1 * K, pos = new Float32Array(n * 3), tc = new Float32Array(n * 3), tn = new Float32Array(n * 3), tl = new Uint8Array(n * 4), idx = [];
      for (let i = 0; i < W1; i++) for (let j = 0; j < K; j++) {
        const gx = ex ? (ex > 0 ? RES : 0) : i, gz = ez ? (ez > 0 ? RES : 0) : i, gi = gz * W1 + gx, v = i * K + j, x = -HALF + gx * CS + ex * OUT[j], z = -HALF + gz * CS + ez * OUT[j];
        pos.set([x, this.heightAt(x, z), z], v * 3);
        const n3 = lay(gx, gz); for (let k = 0; k < 3; k++) { tc[v * 3 + k] = col[gi * 3 + k]; tn[v * 3 + k] = n3[k]; }
        for (let k = 0; k < 4; k++) tl[v * 4 + k] = lies[gi * 4 + k];
        if (i < RES && j < K - 1) { const a = v, b = v + 1, c2 = v + K, d = v + K + 1; if (ex - ez > 0) idx.push(a, c2, b, b, c2, d); else idx.push(a, b, c2, b, d, c2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(tc, 3)); g.setAttribute('normal', new THREE.BufferAttribute(tn, 3)); g.setAttribute('lie', new THREE.BufferAttribute(tl, 4, true)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.renderOrder = 20; this.scene.add(m); this.strips.push(m); this.cull(m, ex * HALF, ez * HALF, HALF + 40);
    }
  }

  // The bed of the open sea past the grid, as a diver sees it: in the same squares as the ground, but only for as far round
  // him as the water lets him see, laid out afresh whenever he has crossed one.
  buildSeaFloor() {
    const R = 20, Q = 2, S = R * 2 + 1, /* (Q: every second node of the ground's own, to reach a hundred metres) */ n = S * S, attr = (T, k, norm) => new THREE.BufferAttribute(new T(n * k), k, norm).setUsage(THREE.DynamicDrawUsage), lies = this.lieAt;
    const pos = attr(Float32Array, 3), tc = attr(Float32Array, 3), tn = attr(Float32Array, 3), tl = attr(Uint8Array, 4, true), idx = attr(Uint16Array, 1); idx.array = new Uint16Array((S - 1) * (S - 1) * 6); idx.count = idx.array.length;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('color', tc); g.setAttribute('normal', tn); g.setAttribute('lie', tl); g.setIndex(idx);
    const m = new THREE.Mesh(g, this.groundMat); m.renderOrder = 20; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; this.scene.add(m); this.lieAt = null;
    let hx = 1e9, hz = 1e9;
    m.follow = (x, z) => {
      const mx = Math.round((x + HALF) / CS / Q) * Q, mz = Math.round((z + HALF) / CS / Q) * Q; if (mx === hx && mz === hz) return; hx = mx; hz = mz;
      let k = 0; const inside = (i, j) => i >= 0 && i < RES && j >= 0 && j < RES, I = idx.array;
      if (mx - R * Q < 0 || mx + R * Q > RES || mz - R * Q < 0 || mz + R * Q > RES) {
        for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
          const v = j * S + i, a = mx + (i - R) * Q, b = mz + (j - R) * Q, gi = (clamp(b, 0, RES) * W1 + clamp(a, 0, RES)), sx = (this.nodeAt(a + 1, b) - this.nodeAt(a - 1, b)) / (2 * CS), sz = (this.nodeAt(a, b + 1) - this.nodeAt(a, b - 1)) / (2 * CS), l = Math.hypot(sx, 1, sz);
          pos.setXYZ(v, -HALF + a * CS, this.nodeAt(a, b), -HALF + b * CS); tn.setXYZ(v, -sx / l, 1 / l, -sz / l);
          const cx = clamp(a, 0, RES), cz = clamp(b, 0, RES), flat = (i, j) => { const q = this.coast[j * W1 + i]; return q < 0 ? bedDown(-q) : this.heights[j * W1 + i]; }, edge = flat(cx, cz); // (the colour at the edge of the grid, for this height)
          const tone = this.silt(this.nodeAt(a, b) - Math.max(SEA - 16, edge - Math.hypot(a - cx, b - cz) * CS * FALL)) / this.silt(this.heights[gi] - edge);
          for (let c = 0; c < 3; c++) tc.array[v * 3 + c] = this.colors[gi * 3 + c] * tone;
          for (let c = 0; c < 4; c++) tl.array[v * 4 + c] = lies[gi * 4 + c];
          if (i < S - 1 && j < S - 1 && !inside(a, b)) { I[k++] = v; I[k++] = v + S; I[k++] = v + 1; I[k++] = v + S; I[k++] = v + S + 1; I[k++] = v + 1; }
        }
        for (const q of [pos, tc, tn, tl, idx]) q.needsUpdate = true;
      }
      g.setDrawRange(0, k);
    };
    m.follow(HALF + 60, 0); return m;
  }

  buildSky() {
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uNoise: { value: noiseMap }, uTime: { value: 0 }, uSky: { value: cloudMap },
        top: { value: new THREE.Color('#3f6f9f') }, mid: { value: new THREE.Color('#93b1c8') }, bottom: { value: new THREE.Color('#dcefff') },
        sunDir: { value: new THREE.Vector3(0.45, 0.75, 0.35).normalize() }, uCover: { value: 0 }, uLight: { value: 1 }, uMoon: { value: 0 }, uDisc: { value: 1 }, uMoonMap: { value: moonMap }, uThermal: { value: 0 }, uGlint: { value: new THREE.Color(1.6, 1.44, 1.12) }, // (the last: what the water throws back of the sun or the moon)
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D uNoise, uSky, uMoonMap; uniform float uTime, uCover, uLight, uThermal, uMoon, uDisc; uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; varying vec3 vP;
        void main(){
          float h = vP.y;
          vec3 c = mix(mid, top, smoothstep(0.0, 0.65, h));
          c = mix(bottom, c, smoothstep(-0.05, 0.16, h));
          float s = max(dot(normalize(vP), sunDir), 0.0);
          // photographed clouds (scripts/bake_sky.py): how much, how brightly lit, and a heavy deck for foul weather,
          // turning slowly overhead. (No smaller copies of the picture: the angle jumps once round.)
          float el = asin(clamp(h, 0.0, 1.0)) * 0.63662, az0 = atan(vP.z, vP.x) * 0.159155;
          vec3 sk = textureLod(uSky, vec2(az0 + uTime * 0.00012, 0.002 + el * 0.996), 0.0).rgb, dk = textureLod(uSky, vec2(-az0 + uTime * 0.0002, 0.002 + el * 0.996), 0.0).rgb;
          float cover = mix(sk.r, 1.0, smoothstep(0.15, 0.85, uCover)) * smoothstep(0.0, 0.05, h) * mix(0.6 + 0.4 * uCover, 1.0, smoothstep(0.03, 0.22, h));
          c += mix(vec3(0.75,0.8,0.9), vec3(1.0,0.9,0.68), uLight) * (pow(s, 900.0) * 3.0 * (1.0 - cover) * (1.0 - uMoon) + (pow(s, 12.0) * 0.18 + pow(s, 3.0) * 0.06) * uLight) * (1.0 - uCover * 0.85);
          // lit by the sun of the hour: its colour on the bright side, the sky's own in the shade, brighter toward the sun
          vec3 sunC = mix(vec3(1.0, 0.98, 0.94), bottom * 1.25, 0.45 * (1.0 - smoothstep(0.1, 0.55, sunDir.y)) + 0.12);
          vec3 cl = mix(mix(top, bottom, 0.62) * 0.82, sunC, smoothstep(0.12, 0.95, sk.g)) + sunC * pow(s, 8.0) * 0.35 * (1.0 - sk.r * 0.6);
          cl = mix(cl, vec3(0.42, 0.45, 0.48) * (0.35 + 1.15 * dk.b), smoothstep(0.1, 0.85, uCover)); // a grey, heavy deck
          cl *= uLight;
          // stars, where the night sky is clear
          vec3 sq = floor(vP * 420.0); float star = step(0.9982, fract(sin(dot(sq, vec3(12.9898, 78.233, 37.719))) * 43758.5453));
          c += star * (1.0 - uLight) * smoothstep(0.04, 0.3, h) * (0.5 + 0.5 * fract(sq.x * 0.37 + sq.z * 0.11)) * 0.9;
          // the moon: full, with a clean edge, and only a breath of light in the air round it
          if (uMoon * uDisc > 0.0 && s > 0.9) {
            vec3 mx = normalize(cross(sunDir, vec3(0.0, 1.0, 0.0))), my = cross(mx, sunDir); mat2 tilt = mat2(0.94, 0.342, -0.342, 0.94);
            vec2 mq = tilt * vec2(dot(normalize(vP), mx), dot(normalize(vP), my)) / 0.033; float mr = length(mq), px = max(fwidth(mr), 0.004);
            c += vec3(0.6, 0.68, 0.85) * uMoon * (0.05 * exp(-max(mr - 1.0, 0.0) * 1.3) + 0.02 * exp(-mr * 0.28));
            c = mix(c, texture2D(uMoonMap, mq * 0.4925 + 0.5).rgb, uMoon * (1.0 - smoothstep(1.0 - px, 1.0 + px * 0.5, mr)));
          }
          c = mix(c, cl, cover * 0.96);
          // far ranges across the water, half lost in the haze (no mipmaps: the angle jumps once round)
          float az = atan(vP.z, vP.x) * 0.1592;
          float ridge = textureLod(uNoise, vec2(az * 2.0, 0.37), 0.0).r * 0.07 + textureLod(uNoise, vec2(az * 9.0, 0.71), 0.0).r * 0.022;
          float ridge2 = textureLod(uNoise, vec2(az * 3.0 + 0.4, 0.13), 0.0).r * 0.05 + textureLod(uNoise, vec2(az * 14.0, 0.5), 0.0).r * 0.016;
          c = mix(c, mix(bottom, top, 0.22), (1.0 - smoothstep(-0.002, 0.002, h - ridge)) * 0.75);
          c = mix(c, mix(bottom, top, 0.36), (1.0 - smoothstep(-0.002, 0.002, h - ridge2)) * 0.75);
          c = mix(bottom, c, smoothstep(-0.02, mix(0.05, 0.42, smoothstep(0.1, 0.85, uCover)), h)); // (under a heavy deck the murk stands higher: a hill lost in it never shows pale against dark cloud)
          // open sky is the coldest thing a thermal sight sees; low cloud is warmer, a soft grey by its own heat (no sun or moon in
          // it), and a heavy deck an even, dull one: always far below the white of a man
          if (uThermal > 0.5) {
            float deck = smoothstep(0.1, 0.85, uCover), warm = mix(0.05 + 0.045 * sk.g, 0.048 + 0.02 * dk.b, deck);
            c = mix(mix(bottom, vec3(0.03), smoothstep(0.0, 0.4, h)), vec3(warm), cover * 0.92 * smoothstep(0.02, mix(0.16, 0.34, deck), h));
          }
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.skyUniforms = skyMat.uniforms;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2900, 32, 16), skyMat);
    this.sky.renderOrder = 50; // after everything solid, so only the visible sky gets shaded
    this.scene.add(this.sky);

    for (let i = 0; i < 372; i++) this.rng(); // (clouds once drew on these numbers; every island stays as it was)
  }
  setSkyHorizon(color) { this.skyUniforms.bottom.value.copy(color); }

  // Lakes: see-through in the shallows, dark where deep, mirroring the sky overhead and the dark line of
  // the far shore low down, a wet lapping line where the water meets the bank, and the sun's glitter.
  buildWater() {
    this.wake = new THREE.Vector4(0, 0, 0, 0); // the player in the water: where, which way he lies, how much he stirs it (over 1: laid out)
    this.waterUniforms = [];
    const hTex = new THREE.DataTexture(this.heights, W1, W1, THREE.RedFormat, THREE.FloatType); hTex.needsUpdate = true;
    const S = this.skyUniforms;
    // sea: 1 near the shore, see-through; 2 out where it is too deep to see into, and so solid: it is drawn before the bed
    // and the sky, which then cost nothing where it hides them
    const mk = (color, opacity, shoreCol, bedCol, foam, sea = 0) => {
      const mat = new THREE.MeshLambertMaterial({ color, transparent: sea !== 2, opacity });
      if (sea) mat.customProgramCacheKey = () => 'sea' + sea;
      // ripples and swell: only the shading is moved, not the sheet itself (ripples.js)
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = { value: 0 }; sh.uniforms.uNoise = { value: noiseMap }; sh.uniforms.uH = { value: hTex }; sh.uniforms.uWaves = { value: waveMap }; surfUniforms(sh);
        Object.assign(sh.uniforms, { uTop: S.top, uMid: S.mid, uBot: S.bottom, uCover: S.uCover, uThermal: S.uThermal, uGlint: S.uGlint, uShore: { value: new THREE.Color(shoreCol) }, uBed: { value: new THREE.Color(bedCol) } });
        this.waterUniforms.push(sh.uniforms.uTime);
        sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <worldpos_vertex>',
          '#include <worldpos_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.uniforms.uMan = { value: this.wake }; sh.fragmentShader = `uniform float uTime, uCover, uThermal; uniform vec3 uGlint; uniform vec4 uMan; uniform sampler2D uNoise, uH; uniform vec3 uTop, uMid, uBot, uShore, uBed; varying vec3 vWPos;${ANY_GLSL}${WAVES_GLSL}
          float bedAt(vec2 p) { // the ground under the water, from the height grid
            vec2 f = clamp((p + ${f1(HALF)}) / ${f1(CS)}, 0.0, ${f1(W1 - 1.001)}); ivec2 i = ivec2(f); f -= vec2(i); vec2 past = max(abs(p) - ${f1(HALF)}, 0.0);
            return -${f1(FALL)} * length(past) + mix(mix(texelFetch(uH, i, 0).r, texelFetch(uH, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uH, i + ivec2(0, 1), 0).r, texelFetch(uH, i + ivec2(1, 1), 0).r, f.x), f.y);
          }\n` + sh.fragmentShader.replace('#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
           vec2 wp = vWPos.xz;
           vec4 wv = wavesAt(wp, uTime, ${sea ? '1.0' : '0.0'}); vec2 rip = wv.xy;
           float gusty = 0.45 + 0.9 * texture2D(uNoise, wp * 0.013 + uTime * 0.006).r; // cat's-paws: rougher and smoother patches drifting over it
           normal = normalize(normal + (viewMatrix * vec4(rip.x * 0.2 * gusty, 0.0, rip.y * 0.2 * gusty, 0.0)).xyz);
           // round a man in it: rings going out from him, and further on the water he breaks
           float stir = 0.0; { vec2 md = wp - uMan.xy; if (uMan.w > 0.0 && dot(md, md) < 12.0) {
             float lie = clamp(uMan.w - 1.0, 0.0, 1.0); vec2 ax = -vec2(sin(uMan.z), cos(uMan.z)); md -= ax * clamp(dot(md, ax), -0.85 * lie, 0.5 * lie); float mr = length(md) + 1e-4, on = min(uMan.w, 1.0);
             normal = normalize(normal + (viewMatrix * vec4(md.x / mr, 0.0, md.y / mr, 0.0)).xyz * sin(mr * 9.0 - uTime * 6.5) * 0.16 * on * exp(-mr * 1.1) * smoothstep(3.4, 2.4, mr));
             stir = on * smoothstep(0.6, 0.15, mr) * smoothstep(0.52, 0.72, texture2D(uNoise, wp * 1.7 + uTime * 0.06).r * 0.6 + texture2D(uNoise, wp * 3.9 - uTime * 0.09).r * 0.4); } } // (thin broken flecks, never a sheet)
           ${sea ? '// the swell under them, broader and rougher where the wind has hold of the water\n normal = normalize(normal + (viewMatrix * vec4(wv.z, 0.0, wv.w, 0.0)).xyz * 0.14 * (0.6 + 0.5 * gusty));' : ''}`)
          .replace('#include <opaque_fragment>', `
           vec3 eyeW = normalize(vViewPosition);
           float facing = clamp(dot(normal, eyeW), 0.0, 1.0);
           ${sea === 2 ? 'const float depth = 9.0, deep = 1.0;' : `float depth = vWPos.y - bedAt(vWPos.xz), deep = smoothstep(${sea ? '-0.1, 2.3' : '0.05, 1.6'}, depth);`}
           // what the surface mirrors: the sky by the angle the reflected ray leaves at, and low down the far shore
           vec3 nW = normalize(mix(vec3(0.0, 1.0, 0.0), normalize((vec4(normal, 0.0) * viewMatrix).xyz), 0.3)), rW = reflect(normalize(vWPos - cameraPosition), nW);
           float up = max(rW.y, 0.0);
           vec3 sky = mix(mix(uBot, uMid, smoothstep(0.0, 0.25, up)), uTop, smoothstep(0.2, 0.8, up));
           sky = mix(sky, vec3(0.5, 0.53, 0.56) * dot(uMid, vec3(0.4)), uCover * 0.6);
           float far = clamp(length(vWPos - cameraPosition) / 260.0, 0.0, 1.0);
           vec3 shore = mix(uShore * (0.35 + 0.65 * dot(uMid, vec3(0.45))), uBot, far * 0.7);
           vec3 mirror = ${sea ? 'sky' : 'mix(shore, sky, smoothstep(0.05, 0.24 + 0.2 * texture2D(uNoise, vWPos.xz * 0.012).r, up))'}; // trees and banks stand up round the far side of a lake
           // deep water is dark and holds the light
           vec3 irr = outgoingLight / max(diffuseColor.rgb, vec3(0.002)); // the light falling on it
           vec3 body = outgoingLight;
           float fres = 0.03 + 0.97 * pow(1.0 - facing, 5.0); // Schlick: little at a steep look, a mirror at a grazing one
           outgoingLight = mix(body, mirror, fres * (0.6 + 0.4 * deep)) * (1.0 - uThermal * 0.85);
           ${sea !== 2 ? `// the bed is lost bit by bit in the green of the water over it, and all of it under what the surface mirrors
           float thru = exp(-${sea ? '1.15' : '1.5'} * max(depth, 0.0)), sees = (1.0 - fres * (0.6 + 0.4 * deep)) * thru; vec3 green = mix(uBed * irr, body, smoothstep(0.2, 2.9, depth));
           float hides = smoothstep(2.4, 3.0, depth) + (1.0 - smoothstep(2.4, 3.0, depth)) * (1.0 - sees);
           outgoingLight = mix(green, mirror, clamp((1.0 - (1.0 - fres * (0.6 + 0.4 * deep))) / max(1.0 - sees, 0.02), 0.0, 1.0)) * (1.0 - uThermal * 0.85);` : ''}
           outgoingLight += uGlint * (1.0 - uThermal) * pow(max(dot(normal, normalize(eyeW + directionalLights[0].direction)), 0.0), 180.0);
           diffuseColor.a = ${sea === 2 ? '1.0' : 'hides'};
           ${sea === 2 ? '' : `// the lapping edge: small waves come in and leave a lace of foam that thins and breaks up as it drains back
           float wash = sin(uTime * 0.9 + texture2D(uNoise, vWPos.xz * 0.03).r * 14.0) * 0.5 + 0.5, reach = 0.05 + 0.16 * wash;
           vec2 fq = vWPos.xz * 0.55 + rip * 0.02; float lace = anyR(fq, ${LAY.ceiling}.0, dFdx(fq), dFdy(fq)).z * 0.6 + anyR(fq * 2.3, ${LAY.ceiling}.0, dFdx(fq * 2.3), dFdy(fq * 2.3)).z * 0.4;
           float edge = (1.0 - smoothstep(0.0, reach, depth)) * smoothstep(-0.02, 0.012, depth);
           float line = 1.0 - smoothstep(0.0, 0.05, abs(depth - reach)); // the front of the wave
           float lap = ${foam.toFixed(2)} * clamp(smoothstep(0.75 - 0.5 * edge, 1.0 - 0.35 * edge, lace + edge * 0.35) * edge * 1.4 + line * smoothstep(0.35, 0.7, lace) * 0.55, 0.0, 1.0) * (${sea ? '0.35 + 0.65' : '0.2 + 0.5'} * smoothstep(0.3, 0.75, lace));
           ${sea ? `// and the breakers: lines of white rolling in over the shallows, building as it gets shallower, ragged along their length
           if (depth < 1.3 && depth > 0.0) {
             float br = fract(depth * 1.15 + uTime * 0.13 + texture2D(uNoise, vWPos.xz * 0.011).r * 1.6), on = smoothstep(1.3, 0.6, depth) * smoothstep(0.02, 0.12, depth) * smoothstep(0.3, 0.55, texture2D(uNoise, vWPos.xz * 0.021 + uTime * 0.008).r);
             lap = max(lap, on * clamp((1.0 - smoothstep(0.0, 0.07, br)) + smoothstep(0.62, 1.0, lace + 0.45 * (1.0 - smoothstep(0.0, 0.4, br))) * (1.0 - smoothstep(0.1, 0.45, br)) * 0.8, 0.0, 1.0) * (0.45 + 0.55 * lace));
           }` : ''}
           outgoingLight = mix(outgoingLight, vec3(0.55) * irr, lap);
           diffuseColor.a = max(diffuseColor.a, lap * 0.9);`}
           outgoingLight = mix(outgoingLight, vec3(0.5) * irr, stir * 0.4); diffuseColor.a = max(diffuseColor.a, stir * 0.45);
           #include <opaque_fragment>`);
      };
      return mat;
    };
    const clear = mk('#0f3138', 1, '#1c2818', '#3f6b62', 1), murky = mk('#2c3622', 1, '#1f2617', '#4a4c2c', 0.25), icy = mk('#1d4656', 1, '#9aa6ad', '#4d7f8c', 0.7); // (deep down, the far bank, the shallows)
    this.buildSea(mk);
    for (const L of this.lakes) {
      if (L.sunk) continue;
      // the surface follows the lake's outline (a little past the shore: the banks hide the rest)
      const pts = [];
      for (let i = 0; i < 96; i++) { const a = (i / 96) * Math.PI * 2, rr = L.r * (this.rimAt(L, a) * 1.24 + 0.08); pts.push(new THREE.Vector2(Math.cos(a) * rr, -Math.sin(a) * rr)); }
      const g = new THREE.ShapeGeometry(new THREE.Shape(pts)); g.rotateX(-Math.PI / 2);
      const snowy = this.dominantBiome(L.x, L.z) === SNOW;
      const m = new THREE.Mesh(g, L.murky ? murky : snowy ? icy : clear);
      m.position.set(L.x, L.level, L.z);
      m.receiveShadow = true;
      this.scene.add(m); g.computeBoundingSphere(); this.cull(m, L.x, L.z, g.boundingSphere.radius + g.boundingSphere.center.length());
    }
    buildLakeLife(this, { SNOW, DESERT });
  }

  // The deep part is solid and flat: its squares are joined into as few large ones as will cover each slice. (Each reaches a little over the
  // next, so that no crack can show where a long side meets two short ones: it is all one colour, and at one height.)
  sheets(cells, pos, slices) {
    const xs = [...new Set(cells.flatMap((c) => [pos[c[1] * 3], pos[c[4 + 1] * 3]]))].sort((a, b) => a - b), zs = [...new Set(cells.flatMap((c) => [pos[c[1] * 3 + 2], pos[c[5] * 3 + 2]]))].sort((a, b) => a - b), col = new Map(xs.map((v, i) => [v, i])), row = new Map(zs.map((v, i) => [v, i])), out = [], n = xs.length;
    for (let s = 0; s < slices; s++) {
      const left = new Set(); for (const c of cells) if (c[0] === s) left.add(row.get(pos[c[1] * 3 + 2]) * n + col.get(pos[c[1] * 3]));
      for (const k of [...left].sort((a, b) => a - b)) {
        if (!left.has(k)) continue; const i = k % n, j = (k - i) / n; let w = 1, h = 1; while (left.has(k + w)) w++; grow: for (;;) { for (let a = 0; a < w; a++) if (!left.has(k + h * n + a)) break grow; h++; }
        for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) left.delete(k + b * n + a);
        const v = pos.length / 3, e = 0.04, x0 = xs[i] - e, x1 = xs[i + w] + e, z0 = zs[j] - e, z1 = zs[j + h] + e; pos.push(x0, SEA, z0, x0, SEA, z1, x1, SEA, z1, x1, SEA, z0); out.push([s, v, v + 1, v + 3, v + 1, v + 2, v + 3]);
      }
    }
    return out;
  }

  // The open sea: one flat sheet from the waterline out past the haze, in two parts (see mk above).
  buildSea(mk) {
    const line = []; for (let v = -HALF; v <= HALF; v += 10) line.push(v); line.unshift(-4400, -2700, -1700); line.push(1700, 2700, 4400); // (past the sky's own edge, wherever on the island one stands)
    const N = line.length, pos = [], at = new Map(), parts = [[], []];
    const vert = (i, j) => { const k = j * N + i; let v = at.get(k); if (v === undefined) { v = pos.length / 3; at.set(k, v); pos.push(line[i], SEA, line[j]); } return v; };
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      let least = 1e9, coast = 1e9;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x = line[i + a], z = line[j + b]; least = Math.min(least, SEA - this.heightAt(x, z)); coast = Math.min(coast, this.coastAt(x, z)); }
      if (coast > 4) continue; // dry land
      const a = vert(i, j), b = vert(i, j + 1), c = vert(i + 1, j + 1), d = vert(i + 1, j);
      parts[least > 3.1 ? 1 : 0].push([Math.floor((Math.atan2((line[j] + line[j + 1]) / 2, (line[i] + line[i + 1]) / 2) / Math.PI + 1) * SLICES / 2) % SLICES, a, b, d, b, c, d]);
    }
    parts[1] = this.sheets(parts[1], pos, SLICES);
    const P = new THREE.Float32BufferAttribute(pos, 3), up = new Float32Array(pos.length); for (let i = 1; i < up.length; i += 3) up[i] = 1;
    const Nn = new THREE.BufferAttribute(up, 3);
    this.sea = parts.map((cells, k) => {
      // cut like a cake round the island: only the slices from the first that can be seen to the last are drawn (skyline.js)
      cells.sort((p, q) => p[0] - q[0]); const idx = [], cuts = Array.from({ length: SLICES }, () => ({ box: new THREE.Box3(), from: 0, to: 0 })), v = new THREE.Vector3();
      for (const [n, ...six] of cells) { const c = cuts[n]; if (c.box.isEmpty()) c.from = idx.length; for (const i of six) { idx.push(i); c.box.expandByPoint(v.fromArray(pos, i * 3)); } c.to = idx.length; }
      const whole = idx.length; for (let i = 0; i < whole; i++) idx.push(idx[i]); // (twice round, so that a run of slices may pass the point where the cut began)
      const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', Nn); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mk('#0d3a47', 1, '#1c2818', '#30787b', 1, k ? 2 : 1));
      m.renderOrder = k ? 10 : -1; m.matrixAutoUpdate = false; m.frustumCulled = false; g.setDrawRange(0, whole); m.userData.whole = whole; m.userData.cuts = cuts.filter((c) => c.to > c.from); for (const c of m.userData.cuts) c.box.expandByScalar(1.2); this.scene.add(m); return m; // (-1: under any smoke or spray)
    });
  }

  // ---------------- culling ----------------
  cull(obj, x, z, r, maxDist = null) {
    obj.matrixAutoUpdate = false; obj.updateMatrix(); // none of these ever move
    obj.layers.set(STILL); this.stirred++; // (so their shadows are drawn once: sunshadow.js)
    const e = { obj, x, z, r, maxDist, side: false }; // (side: it goes when its side of land is seen from afar, and horizon.js stands in for it)
    this.culled.push(e);
    return e;
  }
  setGrass(on) { this.grassOn = on; }
  chunkOf(x, z) { return `${Math.floor(x / CHUNK)}:${Math.floor(z / CHUNK)}`; }
  // Spread instances over per-chunk InstancedMeshes. entries: { m: Matrix4, c?: Color, x, z }
  instanced(geo, mat, entries, { cast = true, receive = true, maxDist = null } = {}) {
    const buckets = new Map(); this.sown.push(...entries);
    for (const e of entries) {
      const k = this.chunkOf(e.x, e.z);
      let b = buckets.get(k);
      if (!b) { b = []; buckets.set(k, b); }
      b.push(e);
    }
    const out = [];
    for (const [k, list] of buckets) {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((e, i) => {
        mesh.setMatrixAt(i, e.m); e.mesh = mesh; e.i = i;
        if (e.c) mesh.setColorAt(i, e.c);
      });
      mesh.castShadow = cast; mesh.receiveShadow = receive;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
      const [cx, cz] = k.split(':').map(Number);
      this.cull(mesh, (cx + 0.5) * CHUNK, (cz + 0.5) * CHUNK, CHUNK * 0.72, maxDist).side = !maxDist;
      out.push(mesh);
    }
    return out;
  }

  // Trees and bushes: flat pictures of them all, and real ones in place of those within `reach` of the camera.
  // A leaf material that dissolves in or out with distance over the last `band` metres before `reach`,
  // sample by sample (flora.js, thin): across the band the real plant and its flat picture change places with no pop and no gap.
  fadeLeaf(nearSide, reach, band) {
    const m = leafMaterial(!nearSide, true), prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev(sh, r); sh.uniforms.uTime = this.leafMat.userData.time;
      sh.uniforms.uReach = { value: reach }; sh.uniforms.uBand = { value: band };
      sh.vertexShader = 'uniform float uReach, uBand; varying float vFade;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
        vFade = smoothstep(uReach - uBand, uReach, distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition));
        ${gone(nearSide ? 'vFade > 0.995' : 'vFade < 0.005')}
        #else
        vFade = ${nearSide ? '0.0' : '1.0'};
        #endif`);
      // (first the picture comes up behind the real one, and only then does that go: never a crown one can see through)
      sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n        ${thin(nearSide ? '1.0 - smoothstep(0.5, 1.0, vFade)' : 'smoothstep(0.0, 0.5, vFade)')}`);
    };
    m.customProgramCacheKey = () => (nearSide ? 'leafNear' : 'leafFar') + reach;
    return m;
  }
  plants(near, far, entries, reach, most, maxDist = null, plain = null) {
    const band = reach * 0.4, nearMat = this.fadeLeaf(true, reach, band), farMat = this.fadeLeaf(false, reach, band);
    this.picture(far, farMat, entries, maxDist, plain); this.grove(near, nearMat, far, this.leafMat, entries, reach, band, most);
  }
  picture(far, mat, entries, maxDist, plain) { this.pictures.push(new Pictures(this, far, mat, entries, maxDist, plain)); }
  // the real ones of a kind near the camera; low: too small to stand in anyone's view
  grove(near, nearMat, far, shadeMat, entries, reach, band, most, low = false) {
    const mesh = new THREE.InstancedMesh(near, nearMat, most);
    mesh.setColorAt(0, new THREE.Color()); mesh.count = 0;
    mesh.castShadow = false; mesh.frustumCulled = false; mesh.renderOrder = 2;
    this.scene.add(mesh);
    // their shadows are thrown by the flat pictures, seen only by the sun (layer 3)
    const many = most * 4, shade = far ? new THREE.InstancedMesh(far, shadeMat, Math.min(many, entries.length)) : {}; // (as far as the shadows' window reaches, corners and all: further than the real ones)
    if (far) { shade.castShadow = true; shade.frustumCulled = false; shade.layers.set(3); this.scene.add(shade); }
    for (const e of entries) e.up = false;
    this.groves.push({ mesh, shade, entries, reach, band, most, low });
  }
  // the far trees' pictures, taken of the near ones (once their leaves have loaded)
  paintFar(renderer) { const [balls] = [this.treeGeo.round.balls]; paintFar(renderer, [firGeometry(), leafyGeometry(balls), bushGeometry()]); }
  // bring the real ones up to date with where the camera is
  tend(camPos) {
    // one kind a frame, unless he is suddenly somewhere else (their shadows follow when the map is next drawn: sunshadow.js)
    const todo = this.todo || (this.todo = []), gone_ = this.tended ? this.tended.distanceToSquared(camPos) : Infinity;
    if (gone_ > 400) { todo.length = 0; this.stirred++; this.passing++; } else if (!todo.length && gone_ < 9) return;
    if (!todo.length) { (this.tended || (this.tended = new THREE.Vector3())).copy(camPos); todo.push(...this.groves); }
    for (const g of todo.splice(0, gone_ > 400 ? todo.length : 1)) {
      // nearest first, so that what they hide is never drawn
      const close = [];
      // the real ones out to a little past reach (the camera moves up to 3 m between updates); the
      // pictures are only taken away well inside the fade, where they are dissolved out anyway
      const out = (g.reach + 5) ** 2, gone = Math.max(0, g.reach - g.band - 5) ** 2;
      for (const e of g.entries) { e.near = false; const dx = e.x - camPos.x, dz = e.z - camPos.z; e.d = dx * dx + dz * dz; if (e.d < out) close.push(e); }
      close.sort((a, b) => a.d - b.d); close.length = Math.min(close.length, g.most);
      const n = close.length;
      if (g.shade.isMesh) { const s = g.shade, top = s.instanceMatrix.count; let k = 0; for (const e of g.entries) if (e.d < SHADE * SHADE && k < top) s.setMatrixAt(k++, e.m); s.count = k; s.visible = k > 0; const a = s.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, k * 16); a.needsUpdate = k > 0; }
      close.forEach((e, i) => { e.near = true; g.mesh.setMatrixAt(i, e.m); g.mesh.setColorAt(i, e.c); });
      for (const e of g.entries) {
        const up = e.near && e.d < gone;
        if (up === e.up) continue;
        e.up = up;
        e.block.put(e, up ? NOWHERE : e.m);
      }
      g.mesh.count = n; g.mesh.visible = n > 0;
      for (const [a, k] of [[g.mesh.instanceMatrix, 16], [g.mesh.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = n > 0; }
    }
  }

  // ---------------- static props (merged per material and chunk) ----------------
  // All that is built while fn runs is one thing: a charge that reaches it takes all of it (wreckage.js)
  tag(fn) { const was = this._thing; this._thing = this.things.push(null) - 1; try { return fn(); } finally { this._thing = was; } }
  claim(bb) { const b = this.things[this._thing] || (this.things[this._thing] = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]); ['x', 'y', 'z'].forEach((k, i) => { b[i * 2] = Math.min(b[i * 2], bb.min[k]); b[i * 2 + 1] = Math.max(b[i * 2 + 1], bb.max[k]); }); }
  apartAt(x, y, z) { return 1 + this.aparts.findIndex((a) => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ && y > a.y); }
  part(geo, mat) {
    const plainLit = mat.isMeshLambertMaterial; if (!plainLit && !this.matList.has(mat)) this.matList.set(mat, this.matList.size); if (this.isle) return; // (it is all made already)
    geo.computeBoundingBox();
    const bb = geo.boundingBox, cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
    // everything with a plain lit colour shares one mesh per chunk
    const lit = mat.isMeshLambertMaterial;
    const cy = (bb.min.y + bb.max.y) / 2, own = this.apartAt(cx, cy, cz); // (own: something that can be blown up)
    const nooks = own && this.aparts[own - 1].ship && !this._out ? this.split(geo) : null; // (inside a ship: each room's faces by themselves)
    const file = (geo, nook) => {
    const key = (lit ? '' : mat.uuid) + '|' + (nook ? 'nook' + nook : this.chunkOf(cx, cz)) + (this._fine ? '|fine' : '') + (own ? '|own' + own : '') + (this._deep || this.below({ x: cx, y: bb.max.y, z: cz }) ? '|deep' : '');
    let e = this.parts.get(key);
    if (!e) { e = { mat: lit ? (this._fine ? fineMat : vertexMat) : mat, geos: [], k: this.chunkOf(cx, cz), fine: this._fine, own, nook, deep: key.endsWith('|deep') }; this.parts.set(key, e); }
    const p = painted(geo, mat, null, !!mat.map, true); if (this._wall) p.userData.wall = this._wall; if (this._dust != null) dusty(p, this._dust);
    if (this._thing >= 0) p.userData.thing = this._thing; plainly(p, true); e.geos.push(p); // a textured material keeps its uv
    };
    if (nooks) for (const [n, g] of nooks) file(g, n); else file(geo, 0);
    if (this._thing >= 0) this.claim(bb);
    if (this._drawn) { const p = nooks ? geo.clone() : geo; const x = bb.max.x - bb.min.x, y = bb.max.y - bb.min.y, z = bb.max.z - bb.min.z; if ((x > 0.06) + (y > 0.06) + (z > 0.06) > 1) { p.boundingBox = bb.clone(); this._drawn.push(p); } } // (wire stops nothing)
  }
  // a shape's triangles by the room each looks into (shrike.js cellAt); what faces nothing but the space inside a wall is left out
  split(geo) {
    const A = geo.attributes, P = A.position, I = geo.index ? geo.index.array : null, N = A.normal, n = I ? I.length : P.count, by = new Map(), e = 0.06; if (!N) geo.computeVertexNormals(); const Q = geo.attributes.normal;
    for (let t = 0; t < n; t += 3) { let x = 0, y = 0, z = 0; const v = [0, 1, 2].map((k) => (I ? I[t + k] : t + k)); for (const i of v) { x += P.getX(i) + Q.getX(i) * e; y += P.getY(i) + Q.getY(i) * e; z += P.getZ(i) + Q.getZ(i) * e; } const c = SK.cellAt(x / 3 - SK.AT.x, y / 3, z / 3 - SK.AT.z); if (c < 0) continue; if (!by.has(c)) by.set(c, []); by.get(c).push(...v); }
    const out = []; for (const [c, list] of by) {
      if (list.length === n) { out.push([c, geo]); continue; } const g = new THREE.BufferGeometry(), at = new Map(), ix = list.map((i) => { let k = at.get(i); if (k === undefined) at.set(i, (k = at.size)); return k; });
      for (const [k, a] of Object.entries(geo.attributes)) { const b = new a.array.constructor(at.size * a.itemSize); for (const [i, j] of at) for (let q = 0; q < a.itemSize; q++) b[j * a.itemSize + q] = a.getComponent(i, q); g.setAttribute(k, new THREE.BufferAttribute(b, a.itemSize, a.normalized)); }
      g.setIndex(ix); g.computeBoundingBox(); out.push([c, g]);
    }
    return out;
  }
  fbox(f, lx, ly, lz, w, h, d, mat, collide = true, kind = 'static') {
    const [wx, wz] = rotXZ(lx, lz, f.rot);
    const odd = f.rot & 1, W = odd ? d : w, D = odd ? w : d;
    const cx = f.x + wx, cz = f.z + wz, by = f.y + ly;
    if (this.isle) this.part(null, mat); else { const g = boxGeo(W, h, D); g.translate(cx, by + h / 2, cz); this.part(g, mat); }
    // a slab, an apron, a step, the deck of a flat roof: what lies on something solid and is broad enough to stand on is stood on, whether
    // or not it was asked for. No boots in the concrete
    if (!collide && (Math.min(W, D) > 0.59 || (Math.min(W, D) > 0.24 && Math.max(W, D) > 2))) { // (and the rim of a roof, the coping of a wall)
      const up = by + h - Math.max(this._floor ?? -1e9, this.physics.groundAt(cx, cz, by + h + 0.005, 0.02)); if (up > 0.015 && up < 0.4 && h - up > -0.03) { collide = true; kind = 'static'; }
    }
    if (collide) { const c = this.physics.add({ type: 'box', minX: cx - W / 2, maxX: cx + W / 2, minY: by, maxY: by + h, minZ: cz - D / 2, maxZ: cz + D / 2, kind }); const p = this.pen && this.pen.get(mat); if (p) c.pen = p; const sf = this.surf && this.surf.get(mat); if (sf) c.surf = sf; }
  }
  // something modelled piece by piece (yardworks.js), put into the scenery as it is; and the plain box that stands for one
  // (made ready beforehand: only what it is made of is wanted, the shapes themselves are there already)
  noted(g) { g.traverse((o) => { if (o.isMesh) this.part(null, o.material); }); }
  model(f, g, turn = 0) { if (this.isle) { this.noted(g); return; } g.position.set(f.x, f.y, f.z); g.rotation.y = f.rot * Math.PI / 2 + turn; g.updateWorldMatrix(true, true); g.traverse((o) => { if (o.isMesh) this.part(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material); }); }
  // A curved roof of sheet, and what closes its ends, to be stood on and shot at as it is drawn, with nothing under it: each of `parts` is
  // [shape, x, y, z, turn, is it the roof], placed as fmesh places it. (wreckage.js cuts the holes in it)
  shell(f, parts) {
    const V = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(); for (const [geo, lx, ly, lz, ry, top] of parts) {
      const [wx, wz] = rotXZ(lx, lz, f.rot), P = geo.attributes.position, I = geo.index, n = I ? I.count : P.count; m.compose(new THREE.Vector3(f.x + wx, f.y + ly, f.z + wz), q.setFromEuler(new THREE.Euler(0, ry + f.rot * Math.PI / 2, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
      const at = (k, d) => { v.fromBufferAttribute(P, I ? I.getX(k) : k).applyMatrix4(m); V.push(v.x, v.y - d, v.z); }; for (let k = 0; k < n; k += 3) { at(k, 0); at(k + 1, 0); at(k + 2, 0); if (top) { at(k, 0.12); at(k + 2, 0.12); at(k + 1, 0.12); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); return this.skin(g);
  }
  // (the same sheet as it is seen from under it: through a hole in it, wreckage.js)
  lining(geo) { const g = geo.clone(), I = g.index.array, n = g.attributes.normal.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } for (let i = 0; i < n.length; i++) n[i] *= -1; return g; }
  skin(g) { g.computeBoundingBox(); const b = g.boundingBox, c = rockField(g, new THREE.Matrix4(), (b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, () => -1e9); if (!c) return null; Object.assign(c, { kind: 'static', surf: 'metal', shell: true, shape: { geo: g, m: new THREE.Matrix4() }, round: [] }); this.physics.add(c); return c; }
  fsolid(f, lx, ly, lz, w, h, d, mat) { const [wx, wz] = rotXZ(lx, lz, f.rot), odd = f.rot & 1, W = odd ? d : w, D = odd ? w : d, x = f.x + wx, y = f.y + ly, z = f.z + wz, c = this.physics.add({ type: 'box', minX: x - W / 2, maxX: x + W / 2, minY: y, maxY: y + h, minZ: z - D / 2, maxZ: z + D / 2, kind: 'static' }), p = this.pen && this.pen.get(mat), s = this.surf && this.surf.get(mat); if (p) c.pen = p; if (s) c.surf = s; }
  fmesh(f, geo, lx, ly, lz, mat, rx = 0, ry = 0, rz = 0) {
    if (this.isle) { this.part(null, mat); return; }
    const [wx, wz] = rotXZ(lx, lz, f.rot);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry + f.rot * Math.PI / 2, rz, 'YXZ'));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(f.x + wx, f.y + ly, f.z + wz), q, new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(m);
    this.part(geo, mat);
  }
  wpos(f, lx, ly, lz) {
    const [wx, wz] = rotXZ(lx, lz, f.rot);
    return new THREE.Vector3(f.x + wx, f.y + ly, f.z + wz);
  }
  addLoot(f, lx, ly, lz) { this.lootSpots.push(this.wpos(f, lx, ly, lz)); }
  addChest(f, lx, ly, lz, rot = 0) { const p = this.wpos(f, lx, ly, lz); this.chestSpots.push({ pos: p, rot: (f.rot + rot) * Math.PI / 2 }); }
  footprint(f, w, d, m = 1) {
    const odd = f.rot & 1, W = (odd ? d : w) / 2 + m, D = (odd ? w : d) / 2 + m;
    this.footprints.push({ minX: f.x - W, maxX: f.x + W, minZ: f.z - D, maxZ: f.z + D });
  }
  // what is built stands on the ground, or on the deck it is put on (_floor: oilrig.js)
  groundUnder(x, z) { return this._floor ?? this.heightAt(x, z); }
  siteY(x, z, s) {
    if (this._floor != null) return this._floor;
    let h = this.heightAt(x, z);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) h = Math.max(h, this.heightAt(x + a * s / 2, z + b * s / 2));
    return h;
  }

  // A straight wall centred on (lx, lz), with real glazed openings centred at `wins` along its length.
  wall(f, alongX, lx, fy, lz, len, H, t, mat, wins = []) {
    const M = this.mats, WW = 1.3, SILL = 1.0, WH = Math.min(1.2, H - SILL - 0.35);
    // a block of it: from a to b along the wall, y0 to y1 up it
    const block = (a, b, y0, y1, th, m, solid, kind, out = 0) => this.fbox(f, alongX ? lx + (a + b) / 2 : lx + out, fy + y0, alongX ? lz + out : lz + (a + b) / 2, alongX ? b - a : th, y1 - y0, alongX ? th : b - a, m, solid, kind);
    let at = -len / 2;
    for (const c of wins) {
      const a = c - WW / 2, b = c + WW / 2, top = SILL + WH, F = 0.07, deep = t + 0.07;
      if (a > at) block(at, a, 0, H, t, mat, true);
      block(a, b, 0, SILL, t, mat, true);
      block(a, b, top, H, t, mat, true);
      // frame, sill inside and out, glazing bars, and the pane
      block(a, b, top - F, top, deep, M.trim, false); block(a - 0.08, b + 0.08, SILL - 0.05, SILL + 0.03, t + 0.18, M.trim, false);
      block(a, a + F, SILL, top, deep, M.trim, false); block(b - F, b, SILL, top, deep, M.trim, false);
      block(c - 0.02, c + 0.02, SILL, top, 0.05, M.trim, false); block(a, b, SILL + WH * 0.62 - 0.02, SILL + WH * 0.62 + 0.02, 0.05, M.trim, false);
      block(a + F, b - F, SILL, top - F, 0.02, M.glass, false);
      // a lit room behind it at night, on some windows: a pane facing out, just inside the glass, so
      // it is never seen from within (outward is the side of the house the wall stands on)
      const out = Math.sign(alongX ? lz : lx), lit = this._winLit || 0;
      if (out && lit && Math.abs(Math.sin(this.old(f.x, f.z)[0] * 12.9898 + this.old(f.x, f.z)[1] * 78.233 + c * 37.719 + lx * 3.1 + lz * 5.3) * 43758.5) % 1 < lit) {
        const pg = new THREE.PlaneGeometry(WW - 2 * F, WH - F), py = fy + SILL + (WH - F) / 2;
        const hg = new THREE.PlaneGeometry(WW * 2.3, WH * 2.6), halo = this._winMat === M.winCool ? M.winHaloCool : M.winHaloWarm, ho = t / 2 + 0.11;
        if (alongX) { this.fmesh(f, pg, lx + c, py, lz - out * 0.015, this._winMat, 0, out > 0 ? 0 : Math.PI, 0); this.fmesh(f, hg, lx + c, py, lz + out * ho, halo, 0, out > 0 ? 0 : Math.PI, 0); }
        else { this.fmesh(f, pg, lx - out * 0.015, py, lz + c, this._winMat, 0, out > 0 ? Math.PI / 2 : -Math.PI / 2, 0); this.fmesh(f, hg, lx + out * ho, py, lz + c, halo, 0, out > 0 ? Math.PI / 2 : -Math.PI / 2, 0); }
      }
      const [wx, wz] = rotXZ(alongX ? lx + c : lx, alongX ? lz : lz + c, f.rot), across = alongX !== !!(f.rot & 1), hx = across ? WW / 2 : t / 2, hz = across ? t / 2 : WW / 2;
      this.physics.add({ type: 'box', kind: 'glass', minX: f.x + wx - hx, maxX: f.x + wx + hx, minY: f.y + fy + SILL, maxY: f.y + fy + top, minZ: f.z + wz - hz, maxZ: f.z + wz + hz });
      at = b;
    }
    if (len / 2 > at) block(at, len / 2, 0, H, t, mat, true);
  }
  house(x, z, rot, w, d, o = {}) {
    const M = this.mats, S = this.style || {};
    let wallM = o.wall || M.wallCream, roofM = o.roof || M.roofRed;
    // the local biome restyles the building (adobe in the desert, snowy roofs up north...)
    if (S.walls && wallM !== M.metal) { const [u, v] = this.old(x, z); wallM = M[S.walls[Math.abs(Math.round(u * 7 + v * 13)) % S.walls.length]]; }
    if (S.roof) roofM = M[S.roof];
    const flat = o.flat || S.flat;
    const H = o.H || 3.3, door = o.door || 1.8, t = 0.25, fy = 0.2;
    // after dark: nearly every window of a base building lit, about half of a home's, few of a barn's
    this._winMat = flat ? M.winCool : M.winWarm; this._winLit = o.lit ?? (flat ? 0.85 : wallM === M.barn ? 0.2 : 0.5);
    const f = { x, z, rot, y: this.siteY(x, z, Math.max(w, d)) - 0.05 };
    const deep = this._floor != null ? 0.04 : 1.6; this.fbox(f, 0, -deep, 0, w + 0.32, deep + 0.2, d + 0.32, M.stone); // (down into the ground; on a steel deck, a sill)
    this._wall = { y: f.y + fy, H }; // (while its walls go up: they weather from the ground and from the eaves)
    const seg = (w - door) / 2, mid = w / 2 - seg / 2; // the wall either side of the door
    const front = o.bare ? [] : o.front ? o.front : w > 8 && seg > 1.9 ? [Math.max(w / 4, door / 2 + 0.85)] : [];
    this.wall(f, true, 0, fy, -d / 2 + t / 2, w, H, t, wallM, o.blind || o.bare ? [] : [0]); // (blind: no window at the back)
    for (const s of [-1, 1]) {
      this.wall(f, false, s * (w / 2 - t / 2), fy, 0, d - 2 * t, H, t, wallM, o.bare ? [] : [0]);
      this.wall(f, true, s * mid, fy, d / 2 - t / 2, seg, H, t, wallM, front.map((c) => s * (c - mid)));
    }
    const lintel = o.door > 3 ? H - 0.9 : Math.min(2.5, H - 0.4);
    this.fbox(f, 0, fy + lintel, d / 2 - t / 2, door, H - lintel, t, wallM);
    // door frame trim
    this.fbox(f, -door / 2 - 0.067, fy, d / 2 + 0.03, 0.12, lintel, 0.08, M.trim, false);
    this.fbox(f, door / 2 + 0.067, fy, d / 2 + 0.03, 0.12, lintel, 0.08, M.trim, false);
    // ceiling / roof
    this.fbox(f, 0, fy + H, 0, w, 0.22, d, M.ceiling);
    if (flat) {
      this.fbox(f, 0, fy + H + 0.22, 0, w + 0.5, 0.3, d + 0.5, roofM, false);
    } else {
      const a = o.pitch || 0.55, half = d / 2 + 0.5, rise = half * Math.tan(a), len = half / Math.cos(a);
      for (const s of [-1, 1]) this.fmesh(f, new THREE.BoxGeometry(w + 0.8, 0.2, len), 0, fy + H + 0.3 + rise / 2, s * half / 2, roofM, s * a);
      const sh = new THREE.Shape();
      sh.moveTo(-d / 2, 0); sh.lineTo(d / 2, 0); sh.lineTo(0, (d / 2) * Math.tan(a)); sh.closePath();
      const gable = new THREE.ExtrudeGeometry(sh, { depth: w - 0.1, bevelEnabled: false });
      const slope = (s) => { const g = new THREE.BoxGeometry(w + 0.8, 0.2, len); g.rotateX(s * a); return [g, 0, fy + H + 0.3 + rise / 2, s * half / 2, 0]; }; this.shell(f, [slope(-1), slope(1), [gable.clone(), -w / 2 + 0.05, fy + H + 0.22, 0, Math.PI / 2]]).surf = null;
      this.fmesh(f, gable, -w / 2 + 0.05, fy + H + 0.22, 0, wallM, 0, Math.PI / 2, 0);
      if (o.chimney) this.fbox(f, w / 4, fy + H + 0.1, -d / 5, 0.7, rise + 1.3, 0.7, M.stone, false); // (from inside the ceiling's thickness: level with its face, the two flickered through each other)
    }
    // the details that make it a building: corner boards, a darker plinth, fascia and ridge, an open door, a step
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.fbox(f, sx * (w / 2 + 0.01), fy, sz * (d / 2 + 0.01), 0.16, H, 0.16, M.trim, false);
    for (const s of [-1, 1]) { this.fbox(f, 0, fy, s * (d / 2 + 0.02), w + 0.04, 0.35, 0.04, M.stone, false); this.fbox(f, s * (w / 2 + 0.02), fy, 0, 0.04, 0.35, d, M.stone, false); }
    if (!flat) {
      const a = o.pitch || 0.55, half = d / 2 + 0.5, rise = half * Math.tan(a);
      for (const s of [-1, 1]) this.fbox(f, 0, fy + H + 0.12, s * half, w + 0.84, 0.24, 0.084, M.trim, false); // (in front of the roof's sloping edge all the way up: any thinner and the two cross just under the tiles, a line that sparkles from afar)
      this.fbox(f, 0, fy + H + 0.32 + rise, 0, w + 0.86, 0.12, 0.3, M.trim, false);
    } else for (const s of [-1, 1]) { this.fbox(f, 0, fy + H + 0.52, s * (d / 2 + 0.22), w + 0.5, 0.18, 0.08, M.trim, false); this.fbox(f, s * (w / 2 + 0.22), fy + H + 0.52, 0, 0.08, 0.18, d + 0.5, M.trim, false); }
    // (hung on the left as he comes in: the camera looks over his right shoulder, and on that side it hid half the room)
    if (door < 3) this.fbox(f, 0.04 - door / 2, fy, d / 2 - t - door / 2 + 0.05, 0.05, lintel - 0.04, door - 0.12, M.woodDark || M.wood); // (solid: walked round, not through)
    this.fbox(f, 0, fy - 0.4, d / 2 + 0.445, door + 0.6, 0.4, 0.69, M.stone, false);
    // how it is built and all that is fixed to it (facade.js)
    const is = (...n) => n.some((k) => wallM === M[k]);
    this._fine = true; // (small things: only drawn from near enough to be made out)
    if (!o.bare) dressHouse(this, f, { w, d, H, door, lintel, front, flat, blind: o.blind, pitch: o.pitch || 0.55, wallM, roofM, hangar: o.use === 'hangar',
      kind: is('barn') ? 'barn' : is('metal') || (o.base && wallM.userData.lay === LAY.corrugated) ? 'shed' : o.base ? 'base' : is('adobe', 'adobeRed', 'adobeLight') ? 'adobe' : is('wallLog') ? 'log' : is('bogWood', 'bogWood2') ? 'board' : 'home' });
    this._wall = null; this._fine = false;
    // interior: furnished for what the building is used for, once everything round it is built
    this._winLit = 0;
    this.interiors.add(f, w, d, H, door, front, o.use || (wallM === M.metal ? 'workshop' : wallM === M.barn ? 'barn' : 'home'));
    this.addLoot(f, w / 4 - 0.5, fy, d / 6);
    if (w * d > 50) this.addLoot(f, -w / 4, fy, -d / 6);
    if (o.chest !== false) this.addChest(f, -w / 2 + 1.0, fy, -d / 2 + 0.75, 2); // against the back wall, opening into the room
    this.footprint(f, w, d);
    // remember the walls and the doorway so bots can find their way in and out
    const odd = f.rot & 1, hw = (odd ? d : w) / 2, hd = (odd ? w : d) / 2;
    const [ox, oz] = rotXZ(0, 1, f.rot), [sx, sz] = rotXZ(1, 0, f.rot);
    const dc = this.wpos(f, 0, 0, d / 2);
    // where daylight comes in: the windows and the door, each with its size and the way it faces into the room (0 +x, 1 -x, 2 +z, 3 -z)
    const open = [], hole = (lx, lz, nx, nz, area, y) => { const p = this.wpos(f, lx, fy + y, lz), [ax, az] = rotXZ(nx, nz, f.rot); open.push({ x: p.x, y: p.y, z: p.z, area, dir: ax > 0.5 ? 0 : ax < -0.5 ? 1 : az > 0.5 ? 2 : 3 }); };
    hole(0, d / 2 - 0.3, 0, -1, door * Math.min(lintel, 3), lintel / 2); if (!o.blind) hole(0, -d / 2 + 0.3, 0, 1, 1.5, 1.6); for (const s of [-1, 1]) hole(s * (w / 2 - 0.3), 0, -s, 0, 1.5, 1.6); for (const c of front) for (const s of [-1, 1]) hole(s * c, d / 2 - 0.3, 0, -1, 1.5, 1.6);
    this.houses.push({ open, minX: f.x - hw, maxX: f.x + hw, minZ: f.z - hd, maxZ: f.z + hd, y0: f.y - 1, top: f.y + fy + H + 0.3, door: { x: dc.x, z: dc.z, ox, oz, sx, sz, w: door } });
    return f;
  }

  crate(x, z, s = 1.2, stack = 1) { return this.tag(() => this.buildCrate(x, z, s, stack)); }
  buildCrate(x, z, s = 1.2, stack = 1) {
    const y = this.groundUnder(x, z) - 0.06, f = { x, z, y, rot: 0 };
    for (let i = 0; i < stack; i++) {
      this.fsolid(f, 0, i * s, 0, s, s, s, this.mats.plank); this.model({ ...f, y: y + i * s }, crate(s, this.mats.plank, this.mats.crateWood, Math.abs(Math.round(this.old(x, z)[0] * 7 + this.old(x, z)[1] * 3 + i)) % 9973), i ? 0.06 * ((i * 7 + Math.round(this.old(x, z)[0])) % 3 - 1) : 0);
    }
  }
  logPile(x, z, rot) { return this.tag(() => this.buildLogPile(x, z, rot)); }
  buildLogPile(x, z, rot) {
    const y = this.heightAt(x, z), f = { x, z, y, rot };
    const rows = [[-0.75, 0, 0.75], [-0.38, 0.38], [0]];
    rows.forEach((row, ri) => row.forEach((ox) => {
      const [wx, wz] = rotXZ(ox, 0, rot); this.model({ ...f, x: x + wx, z: z + wz, y: y + 0.38 + ri * 0.66 }, trunk(0.37, 5.8 + (ri * 3 + ox) % 0.3, Math.round(ox * 100 + ri * 31) + 500, this.mats.bark));
    }));
    this.model(f, stakes(2.3, 1.2, 6, this.mats.woodDark));
    // collider only for the bounding box
    const odd = rot & 1, W = odd ? 6 : 2.3, D = odd ? 2.3 : 6;
    this.physics.add({ type: 'box', minX: x - W / 2, maxX: x + W / 2, minY: y, maxY: y + 2, minZ: z - D / 2, maxZ: z + D / 2, kind: 'static' });
    this.footprint(f, 2.3, 6, 0.5);
  }
  hayBale(x, z) { return this.tag(() => this.buildHayBale(x, z)); }
  buildHayBale(x, z) {
    const y = this.heightAt(x, z), f = { x, z, y, rot: 0 };
    if (this.isle) this.part(null, this.mats.hay); else { const t = Math.sin(this.old(x, z)[0] * 3 + this.old(x, z)[1]) * 0.12, B = bale(); this.fmesh(f, B.body, 0, 0.66, 0, this.mats.hay, 0, t, 0); for (const g of B.ends) this.fmesh(f, g, 0, 0.66, 0, paint('#7d6a38'), 0, t, 0); for (const g of B.twine) this.fmesh(f, g, 0, 0.66, 0, paint('#cfc39a'), 0, t, 0); }
    this.physics.add({ type: 'box', minX: x - 0.65, maxX: x + 0.65, minY: y, maxY: y + 1.45, minZ: z - 0.75, maxZ: z + 0.75, kind: 'static' });
  }
  fence(x0, z0, x1, z1, gapAt = -1) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.5));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(x0, x1, t), z = lerp(z0, z1, t), y = this.heightAt(x, z);
      if (!this.isle) for (const g of fencePost(i + x0)) this.fmesh({ x, z, y: y - 0.3, rot: 0 }, g, 0, 0, 0, this.mats.fence);
      if (i < n && i !== gapAt) {
        const xn = lerp(x0, x1, (i + 1) / n), zn = lerp(z0, z1, (i + 1) / n), yn = this.heightAt(xn, zn);
        const mx = (x + xn) / 2, mz = (z + zn) / 2, my = (y + yn) / 2;
        const seg = Math.hypot(xn - x, zn - z), ang = Math.atan2(xn - x, zn - z);
        for (const ry of [0.45, 0.95]) {
          const g = fenceRail(seg, i * 2 + ry + z0);
          this.fmesh({ x: mx, z: mz, y: my, rot: 0 }, g, 0, ry, 0, this.mats.fence, 0, ang, 0);
        }
        const hw = Math.abs(xn - x) > Math.abs(zn - z);
        this.physics.add({ type: 'box', minX: Math.min(x, xn) - (hw ? 0 : 0.1), maxX: Math.max(x, xn) + (hw ? 0 : 0.1), minZ: Math.min(z, zn) - (hw ? 0.1 : 0), maxZ: Math.max(z, zn) + (hw ? 0.1 : 0), minY: my - 0.5, maxY: my + 1.1, kind: 'static', rail: true });
      }
    }
  }
  // An army tent: canvas walls and a ridge roof on a boarded floor, open at both ends to walk through, and furnished for
  // its use like any other building (interiors.js). It counts as one too: its own light, no rain in it, quieter inside.
  armyTent(...a) { return this.tag(() => this.buildArmyTent(...a)); }
  buildArmyTent(x, z, rot, w, l, color, use) {
    const f = { x, z, y: this.heightAt(x, z), rot }, c = paint(color), dark = paint('#3b3f2c'), pole = paint('#6a6256'), rope = paint('#cfc9b0');
    const E = 1.95, R = 3.0, t = 0.05, DOOR = 1.7, DH = 2.12, hw = w / 2, hl = l / 2, up = (a) => R - (R - E) * Math.abs(a) / hw; // eaves, ridge, and the roof's height at any point across
    const shape = (pts) => { const s = new THREE.Shape(); pts.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b))); s.closePath(); return s; }, thick = (pts, d, lz) => this.fmesh(f, new THREE.ExtrudeGeometry(shape(pts), { depth: d, bevelEnabled: false }), 0, 0, lz, c);
    thick([[-hw, 0], [-hw, E], [0, R], [hw, E], [hw, 0], [hw - t, 0], [hw - t, E - 0.03], [0, R - 0.07], [-hw + t, E - 0.03], [-hw + t, 0]], l - 0.02, -hl + 0.01); // the walls and the roof, one skin with an inside and an outside
    for (const lz of [-hl, hl - t]) thick([[-hw + 0.01, 0], [-hw + 0.01, E - 0.02], [0, R - 0.02], [hw - 0.01, E - 0.02], [hw - 0.01, 0], [DOOR / 2, 0], [DOOR / 2, DH], [-DOOR / 2, DH], [-DOOR / 2, 0]], t, lz); // the ends, each with its doorway
    this.fbox(f, 0, 0, 0, w - 0.11, 0.2, l - 0.11, paint(COL.wood), false);
    { const [W, D] = rot & 1 ? [l - 0.11, w - 0.11] : [w - 0.11, l - 0.11]; this.physics.add({ type: 'box', kind: 'static', minX: x - W / 2, maxX: x + W / 2, minY: f.y - 0.2, maxY: f.y + 0.2, minZ: z - D / 2, maxZ: z + D / 2, surf: 'wood' }); }
    for (const s of [-1, 1]) {
      this.fmesh(f, new THREE.CylinderGeometry(0.1, 0.1, DOOR + 0.3, 10).rotateZ(Math.PI / 2), 0, DH + 0.06, s * (hl + 0.07), dark); // the door flap, rolled up and tied
      for (const a of [-0.55, 0.55]) this.fbox(f, a, DH - 0.08, s * (hl + 0.07), 0.03, 0.28, 0.22, rope, false);
      this.fmesh(f, new THREE.CylinderGeometry(0.03, 0.03, hl, 8).rotateX(Math.PI / 2), 0, R - 0.12, s * hl / 2, pole); // the ridge pole
      for (let k = 0; k < 4; k++) { const lz = -hl + 0.4 + k * (l - 0.8) / 3; this.fmesh(f, new THREE.CylinderGeometry(0.012, 0.012, 2.3, 4).rotateZ(s * 0.6), s * (hw + 0.64), 0.98, lz, rope); this.fbox(f, s * (hw + 1.27), 0, lz, 0.05, 0.16, 0.05, pole, false); this.fmesh(f, new THREE.CylinderGeometry(0.028, 0.028, E - 0.05, 6).translate(0, E / 2, 0), s * (hw - 0.09), 0, lz, pole); }
      for (let k = 0; k < 2; k++) this.fbox(f, s * (hw + 0.012), 1.05, -l / 4 + k * l / 2, 0.03, 0.5, 0.8, dark, false); // window flaps, down
    }
    // what stops a man, a round (canvas: hardly) and the camera: the walls, the ends beside the doorways, the roof in steps
    const col = (lx, ly, lz, W, h, D) => { const [ox, oz] = rotXZ(lx, lz, rot), [a, b] = rot & 1 ? [D, W] : [W, D]; this.physics.add({ type: 'box', kind: 'static', minX: x + ox - a / 2, maxX: x + ox + a / 2, minY: f.y + ly, maxY: f.y + ly + h, minZ: z + oz - b / 2, maxZ: z + oz + b / 2, pen: 0.003, surf: 'cloth' }); };
    const side = hw - DOOR / 2, N = 5;
    for (const s of [-1, 1]) {
      col(s * (hw - 0.03), -0.3, 0, 0.07, E + 0.3, l);
      for (const q of [-1, 1]) col(q * (DOOR / 2 + side / 2), -0.3, s * (hl - 0.03), side, E + 0.3, 0.07);
      col(0, DH, s * (hl - 0.03), w * 0.6, R - DH - 0.3, 0.07);
      for (let k = 0; k < N; k++) { const a = (k + 0.5) / N * hw; col(s * a, up(a) - 0.13, 0, hw / N, 0.16, l); }
    }
    // the way through stays clear, end to end
    for (let q = -hl; q <= hl + 0.01; q += 0.7) { const [ox, oz] = rotXZ(0, q, rot); this.interiors.clear(x + ox, z + oz, 0.62); }
    this.interiors.add(f, w, l, 2.75, DOOR, [], use);
    const odd = rot & 1, HW = odd ? hl : hw, HD = odd ? hw : hl, [ox, oz] = rotXZ(0, 1, rot), [sx, sz] = rotXZ(1, 0, rot), dc = this.wpos(f, 0, 0, hl), open = [];
    for (const s of [-1, 1]) { const q = this.wpos(f, 0, 1.2, s * (hl - 0.2)), [ax, az] = rotXZ(0, -s, rot); open.push({ x: q.x, y: q.y, z: q.z, area: 3.4, dir: ax > 0.5 ? 0 : ax < -0.5 ? 1 : az > 0.5 ? 2 : 3 }); }
    this.houses.push({ canvas: t, open, minX: x - HW, maxX: x + HW, minZ: z - HD, maxZ: z + HD, y0: f.y - 1, top: f.y + R, door: { x: dc.x, z: dc.z, ox, oz, sx, sz, w: DOOR }, under: (X, Z) => f.y + up(odd ? Z - z : X - x) - 0.04 });
    this.footprint(f, w, l);
    return f;
  }
  tent(x, z, mat, faceAngle) { return this.tag(() => this.buildTent(x, z, mat, faceAngle)); }
  buildTent(x, z, mat, faceAngle) {
    const y = this.heightAt(x, z), f = { x, z, y, rot: 0 };
    // a ridge tent, its door end facing the fire (remade.js)
    if (this.isle) this.part(null, mat); else { const T = ridgeTent(), put = (l, m) => l.forEach((g) => this.fmesh(f, g, 0, 0, 0, m, 0, faceAngle, 0)); put(T.cloth, mat); put(T.ropes, paint('#c9c2a6')); put(T.pegs, paint('#50565b')); put(T.poles, this.mats.woodDark); }
    // inside: a groundsheet, a sleeping bag on its mat, a pillow, a pack and a lantern
    const lay = (g, lx, ly, lz, color) => this.fmesh(f, g.translate(lx, ly, lz), 0, 0, 0, paint(color), 0, faceAngle, 0), B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    lay(B(2.5, 0.03, 3.1), 0, 0.03, 0, '#33382a'); lay(B(0.7, 0.05, 1.95), -0.5, 0.07, -0.35, '#3e5a78'); lay(new THREE.CapsuleGeometry(0.28, 1.2, 4, 12).rotateX(Math.PI / 2).scale(1, 0.42, 1), -0.5, 0.18, -0.25, '#4a5238'); lay(pillow(0.48, 0.32, 0.12), -0.5, 0.11, -1.15, '#c9c5b6');
    lay(soft(0.34, 0.5, 0.26, 0.06), 0.62, 0.05, -1.1, '#5d6446'); lay(soft(0.36, 0.13, 0.28, 0.05), 0.62, 0.46, -1.1, '#5d6446'); lay(soft(0.26, 0.22, 0.09, 0.035), 0.62, 0.12, -0.94, '#454b34'); lay(B(0.5, 0.28, 0.4), 0.6, 0.19, -0.4, '#8d7350'); lay(new THREE.CylinderGeometry(0.06, 0.07, 0.2, 10), 0.6, 0.43, -0.4, '#50565b');
    // the canvas either side and at the back stops a man; the way in is open (the tent stands at any angle, so: rows of posts)
    { const ca = Math.cos(faceAngle), sa = Math.sin(faceAngle), post = (lx, lz) => this.physics.add({ type: 'cyl', x: x + lx * ca + lz * sa, z: z - lx * sa + lz * ca, r: 0.2, minY: y - 0.5, maxY: y + 1.25, kind: 'static', pen: 0.003, surf: 'cloth' });
      for (let k = 0; k <= 10; k++) for (const s of [-1, 1]) post(s * 1.25, -1.6 + k * 0.32); for (let k = -3; k <= 3; k++) post(k * 0.33, -1.6); for (const s of [-1, 1]) post(s * 0.95, 1.6); }
    this.footprints.push({ minX: x - 2.2, maxX: x + 2.2, minZ: z - 2.2, maxZ: z + 2.2 });
  }
  campfire(x, z) {
    const y = this.heightAt(x, z), f = { x, z, y, rot: 0 };
    { const [u, v] = this.old(x, z); let q = Math.abs(Math.round(u * 13 + v * 29)) + 5; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; for (const [g, c] of hearth(rnd)) this.fmesh(f, g, 0, 0, 0, paint(c)); }
    const fl = fire(this.skyUniforms.uLight); fl.position.set(x, y, z); this.scene.add(fl); this.cull(fl, x, z, 4, 320); (this.hearths || (this.hearths = [])).push(new THREE.Vector3(x, y + 0.8, z));
    if (!this.fireTick) { this.fireTick = true; this.animated.push(burn); }
    // log benches round it, each lying side on to the fire, so that whoever sits on one faces it
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4, bx = x + Math.cos(a) * 2.35, bz = z + Math.sin(a) * 2.35;
      const by = Math.min(...[-0.9, 0, 0.9].map((k) => this.heightAt(bx - Math.sin(a) * k, bz + Math.cos(a) * k))) - 0.03;
      this.model({ x: bx, z: bz, y: by + 0.2, rot: 0 }, trunk(0.24, 1.9, i + 3, this.mats.bark), -a);
      (this.seats || (this.seats = [])).push({ x: bx, z: bz, yaw: Math.atan2(bx - x, bz - z) }); // (and the way he faces)
    }
  }
  silo(x, z) { return this.tag(() => this.buildSilo(x, z)); }
  buildSilo(x, z) {
    const y = this.heightAt(x, z), f = { x, z, y, rot: 0 };
    this.model(f, silo(2.6, 10, this.mats.silo, this.style && this.style.roof ? this.mats[this.style.roof] : this.mats.metalDark));
    this.physics.add({ type: 'cyl', x, z, r: 2.6, minY: y - 1, maxY: y + 10, kind: 'static' }); this.shell(f, [[new THREE.CylinderGeometry(0.42, 2.77, 1.6, 18), 0, 10.75, 0, 0]]);
    this.footprints.push({ minX: x - 3, maxX: x + 3, minZ: z - 3, maxZ: z + 3 });
  }
  tower(x, z, o = {}) { return this.tag(() => this.buildTower(x, z, o)); }
  buildTower(x, z, o = {}) {
    const W0 = this.mats, M = { ...W0, wood: W0.towerSteel, plank: W0.towerDeck }, Hh = o.H || 9, y = this.siteY(x, z, 5), f = { x, z, y, rot: 0 };
    const solid = (lx, ly, lz, w, h, d, mat) => this.fsolid(f, lx, ly, lz, w, h, d, mat);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) solid(sx * 2, -1, sz * 2, 0.36, Hh + 1, 0.36, M.wood);
    solid(0, Hh, 0, 4.8, 0.3, 4.8, M.plank);
    const top = Hh + 0.3; (this.covers || (this.covers = [])).push({ minX: x - 2.5, maxX: x + 2.5, minZ: z - 2.5, maxZ: z + 2.5, y0: y + top - 0.2, top: y + top + 2.6 }); // (it does not rain under its roof)
    solid(0, top, -2.33, 4.8, 1.0, 0.14, M.wood); for (const s of [-1, 1]) { solid(s * 2.33, top, 0, 0.14, 1.0, 4.5, M.wood); solid(s * 1.55, top, 2.33, 1.7, 1.0, 0.14, M.wood); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) solid(sx * 2.2, top, sz * 2.2, 0.18, 2.5, 0.18, M.wood);
    this.shell(f, [[new THREE.BoxGeometry(5.5, 0.12, 5.5).rotateX(-0.0726), 0, top + 2.6, 0, 0]]);
    this.model(f, watchtower(Hh, W0.towerDeck)); // (yardworks.js)
    this.ladders.push({ x, z: z + 2.75, nx: 0, nz: 1, rung0: y + 0.38, top: y + top, r: 0.8, minY: y - 0.5, maxY: y + top + 0.3 });
    if (!o.metal) this.chestSpots.push({ pos: new THREE.Vector3(x, y + top, z - 1.2), rot: Math.PI });
    this.addLoot(f, 1.2, top, 0.8);
    this.footprint(f, 5, 6, 0.5);
    if (o.metal) return;
    // flag
    this.fbox(f, 2.2, top + 2.5, 2.2, 0.06, 2.0, 0.06, M.metalDark, false);
    this.fbox(f, 2.2, top + 3.8, 2.75, 0.02, 0.6, 1.0, M.flag, false);
  }

  async populate(physics, pace) {
    await pace.step('bases', 'Building bases and roads');
    this.physics = physics; this.rng.at(-1559115703); // (the dice as they always lay when the places are built, however many were thrown for the country round them)
    // the rocks along the lake shores are solid too
    if (this.shoreRocks) {
      const q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3();
      for (const [x, y, z, ry, sc] of this.shoreRocks.list) this.rockColliders(this.shoreRocks.geo, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), s.setScalar(sc)), x, z, y);
    }
    const M = this.mats;
    let nth = 0;
    for (const p of this.pois) {
      const { x, z } = p; await pace.at(0.9 * nth++ / this.pois.length);
      this.style = STYLE[BIOME_IDS[p.biome]] || null;
      switch (p.type) {
        case 'base': this.style = null; buildBase(this, p); break;
        case 'cp': this.style = null; buildOutpost(this, p); break;
        case 'lodge':
          this.house(x, z - 9, 0, 12, 9, { wall: M.wallLog, roof: M.roofGreen, H: 3.6, door: 2.2, chimney: true });
          this.house(x - 19, z + 8, 1, 7, 6, { wall: M.wallCream, roof: M.roofRed });
          this.house(x + 19, z + 6, 3, 7, 6, { wall: M.wallBlue, roof: M.roofBrown });
          this.house(x + 2, z + 22, 2, 7, 6, { wall: M.wallOrange, roof: M.roofGrey });
          this.crate(x + 7, z + 4); this.crate(x - 6, z + 3, 1.2, 2); this.crate(x - 8, z - 18);
          this.addLoot({ x, z, y: this.heightAt(x, z), rot: 0 }, 0, 0, 3);
          break;
        case 'yard':
          this.house(x, z - 7, 0, 18, 12, { wall: M.metal, roof: M.roofBlue, H: 5.5, door: 5, flat: true });
          this.house(x - 18, z + 12, 1, 6, 5, { wall: M.wallMint, roof: M.roofGrey });
          this.logPile(x + 13, z + 13, 0); this.logPile(x + 5, z + 17, 1); this.logPile(x - 4, z + 22, 0);
          this.crate(x + 11, z - 1, 1.3, 2); this.crate(x - 12, z - 2); this.crate(x + 18, z + 4);
          this.addLoot({ x, z, y: this.heightAt(x + 7, z + 6), rot: 0 }, 7, 0, 6);
          break;
        case 'camp': {
          const mats = [M.tentA, M.tentB, M.tentC, M.tentA, M.tentB];
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 + 0.3, tx = x + Math.cos(a) * 10, tz = z + Math.sin(a) * 10;
            this.tent(tx, tz, mats[i], Math.atan2(x - tx, z - tz));
            this.lootSpots.push(new THREE.Vector3(tx + (x - tx) * 0.25, this.heightAt(tx, tz), tz + (z - tz) * 0.25));
          }
          this.campfire(x, z);
          this.crate(x - 6, z - 15); this.crate(x - 15, z + 6, 1.2, 2);
          break;
        }
        case 'farm':
          this.house(x + 10, z - 4, 3, 12, 16, { wall: M.barn, roof: M.roofGrey, H: 5.2, door: 4.2, pitch: 0.7 });
          this.house(x - 8, z + 22, 0, 8, 7, { wall: M.wallPink, roof: M.roofBlue, chimney: true });
          this.silo(x + 24, z + 14);
          this.hayBale(x - 2, z + 4); this.hayBale(x - 2, z + 6); this.hayBale(x + 1, z + 9); this.hayBale(x + 20, z - 18);
          this.fence(x - 42, z - 24, x - 14, z - 24, 5);
          this.fence(x - 42, z - 24, x - 42, z + 8, -1);
          this.fence(x - 42, z + 8, x - 14, z + 8, 3);
          this.fence(x - 14, z - 24, x - 14, z + 8, 6);
          break;
        case 'ranger':
          this.tower(x, z);
          this.house(x - 15, z + 8, 1, 7, 6, { wall: M.wallLog, roof: M.roofGreen });
          this.house(x + 14, z - 6, 3, 6, 5, { wall: M.wallMint, roof: M.roofBrown });
          this.crate(x + 5, z + 9); this.crate(x - 6, z - 8, 1.2, 2);
          break;
        case 'cabins': {
          const cfg = [[-12, -9, 1, M.wallOrange, M.roofBrown], [12, -9, 3, M.wallCream, M.roofRed], [-12, 10, 1, M.wallBlue, M.roofGrey], [12, 10, 3, M.wallPink, M.roofGreen]];
          for (const [ox, oz, r, w, rf] of cfg) this.house(x + ox, z + oz, r, 6, 5, { wall: w, roof: rf });
          this.crate(x, z - 2); this.crate(x + 2, z + 17);
          this.addLoot({ x, z, y: this.heightAt(x, z + 4), rot: 0 }, 0, 0, 4);
          break;
        }
        case 'rocks':
          // big boulders come from buildRocks; add a little cache in the middle
          this.crate(x + 3, z - 2); this.crate(x - 4, z + 3, 1.2, 2);
          this.addLoot({ x, z, y: this.heightAt(x, z), rot: 0 }, 0, 0, 0);
          break;
        default: break;
      }
    }
    this.style = null;
    await pace.at(0.9); this.interiors.furnishAll();
    pace.early(); await pace.step('rocks'); this.buildRocks();
    pace.early(); await pace.step('trees'); this.buildTrees();
    await pace.step('brush'); this.buildUnderbrush();
    pace.early(); await pace.step('litter'); buildLitter(this, { FOREST, SNOW, DESERT, SWAMP, AUTUMN }); for (const [was, a] of this.reseat) { if (was) physics.remove(was); if (a) this.rockColliders(...a); } this.reseat = null;
    await pace.step('join'); await this.finalizeParts(pace);
    this.rooms = new Rooms(this, HALF); if (this.isle) this.isle.done();
    // freight containers and the big fuel tanks are steel, wherever they were put down: sparks and a ping, not chips of stone (weapons.js)
    for (const l of physics.grid.values()) for (const c of l) if (!c.surf && c.kind === 'static') { const w = c.maxX - c.minX, d = c.maxZ - c.minZ; if (c.type === 'cyl' ? c.r === 2.35 : c.type === 'box' && Math.abs(Math.min(w, d) - 2.44) < 0.01 && Math.abs(Math.max(w, d) - 6.06) < 0.01) c.surf = 'metal'; }
    for (const [c, x, z] of this.stacks || []) { for (const [a, b, h] of [[1.02, 0, 0.85], [0, 1, 0.57]]) physics.add({ ...c, minX: x + a - 0.5, maxX: x + a + 0.5, minZ: z + b - 0.5, maxZ: z + b + 0.5, maxY: c.minY + 0.3 + h }); c.minX = x - 0.5; c.maxX = x + 0.5; c.minZ = z - 0.5; c.maxZ = z + 0.5; } this.stacks = null; for (const [c, w, d, h] of this.trims || []) { const x = (c.minX + c.maxX) / 2, z = (c.minZ + c.maxZ) / 2; c.minX = x - w / 2; c.maxX = x + w / 2; c.minZ = z - d / 2; c.maxZ = z + d / 2; if (h) c.maxY = c.minY + 0.3 + h; } this.trims = null; // (tyres: nothing stops a man in the empty corner)
    physics.built = true; for (const [c, q] of this.heaps || []) physics.heap(c, q); this.heaps = null; for (let i = 0; i < BODIES.length; i += 6) physics.addBody(...BODIES.slice(i, i + 6).map((v) => v / 100)); // (last of all, so that nothing is laid out differently for them)
  }

  // footprints bucketed by 16 m cell (each footprint is listed in every cell it touches, padded)
  fpList(x, z) {
    if (this._fpN !== this.footprints.length) {
      this._fpN = this.footprints.length;
      const G = (this._fpGrid = new Map()), P = 4;
      for (const f of this.footprints) {
        for (let cx = Math.floor((f.minX - P) / 16); cx <= Math.floor((f.maxX + P) / 16); cx++) for (let cz = Math.floor((f.minZ - P) / 16); cz <= Math.floor((f.maxZ + P) / 16); cz++) {
          const k = cx * 4096 + cz;
          let l = G.get(k);
          if (!l) G.set(k, (l = []));
          l.push(f);
        }
      }
    }
    return this._fpGrid.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16));
  }
  inFootprint(x, z, margin = 0) {
    const l = this.fpList(x, z);
    if (l) for (const fp of l) if (x > fp.minX - margin && x < fp.maxX + margin && z > fp.minZ - margin && z < fp.maxZ + margin) return true;
    return false;
  }
  // How far the ground rises or falls within a car's length of a spot.
  unevenAt(x, z, r = 2.6) { const y = this.heightAt(x, z); let m = 0; for (let a = 0; a < 8; a++) m = Math.max(m, Math.abs(this.heightAt(x + Math.cos(a * Math.PI / 4) * r, z + Math.sin(a * Math.PI / 4) * r) - y)); return m; }
  // dealing: while trees, stones and all that are dealt out over the island. One place more or less that says no shifts every throw of
  // the dice after it, and with that everything that grows; so then a fresh place does not count, and `taken` keeps its ground clear after
  taken(x, z, m = 1) { return HP.built(x, z, 2 + m) || PT.built(x, z, 2 + m) || RU.built(x, z, 2 + m) || (this.pathDist(x, z) < 3.2 && !(this.pathDist(x, z, true) < 3.2)); }
  isClear(x, z, margin) {
    if (Math.abs(x) > HALF - 4 || Math.abs(z) > HALF - 4) return false;
    for (const p of this.pois) {
      if (p.fresh && this.dealing) continue;
      const core = p.flat ? p.flat / p.r : p.type === 'rocks' ? 0.35 : p.type === 'camp' ? 0.85 : 0.62;
      const dx = x - p.x, dz = z - p.z, rr = p.r * core;
      if (dx * dx + dz * dz < rr * rr) return false;
    }
    for (const L of this.lakes) if (Math.abs(x - L.x) < L.r * 2.6 && Math.abs(z - L.z) < L.r * 2.6 && this.lakeDist(L, x, z) < L.r * 1.15) return false;
    if (this.nearPath(x, z, 3.2)) return false;
    return !this.inFootprint(x, z, margin) || !!this.dealing && (HP.built(x, z, 4) || PT.built(x, z, 4) || RU.built(x, z, 4));
  }

  buildRocks() {
    const rng = this.rng;
    // four scanned boulders (rockdata.js), so no two in sight look the same
    const geos = ROCKS.map(({ p, i }) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.map((v) => v / 1000), 3)); g.setIndex(i); g.computeVertexNormals(); return g; });
    const list = []; this.reseat = []; // (stones that lie otherwise than they used to: the old outline keeps its place until all else is laid out, and nothing else on the island moves)
    for (const stone of this.pois.filter((q) => q.type === 'rocks')) {
      for (let i = 0; i < 26; i++) {
        const a = rng() * Math.PI * 2, d = 6 + rng() * stone.r * 0.9;
        list.push([stone.x + Math.cos(a) * d, stone.z + Math.sin(a) * d, 2.2 + rng() * 4.5]);
      }
    }
    if (this.isle) { list.push(...this.isle.d.ways); for (const p of this.pois) if (p.breach) p.breach.cover = true; }
    else { const n = list.length; this.approaches(list); if (this.rec) this.rec.ways = list.slice(n); } // (with its own dice: the rest of the map stays as it was)
    let tries = 0; this.dealing = true;
    const target = Math.round(340 * AREA);
    while (list.length < target && tries++ < target * 14) {
      const [x, z] = this.spot(rng, 10);
      if (!this.isClear(x, z, 2)) continue;
      // deserts and mountains are rockier than the woods
      const w = this.biomeAt(x, z), rocky = 0.55 + w[DESERT] * 0.9 + w[SNOW] * 0.6;
      if (rng() > rocky) continue;
      list.push([x, z, 0.5 + Math.pow(rng(), 2.2) * (3.2 + w[DESERT] * 2.5)]);
    }
    for (const [x, z, sc] of HP.STONES) list.push(Object.assign([HP.AT.x + x, HP.AT.z + z, sc], { own: true })); for (const [x, z, sc] of PT.STONES) list.push(Object.assign([PT.AT.x + x, PT.AT.z + z, sc], { own: true }));
    { const r = mulberry32(6101), on = []; for (let i = 0; i < 900 && on.length < 70; i++) { const up = i % 3 === 0, a = r() * 6.283, d = up ? r() * 40 : 84 + r() * 95, x = RU.AT.x + (up ? RU.RISE[0] : 0) + Math.cos(a) * d, z = RU.AT.z + (up ? RU.RISE[1] : 0) + Math.sin(a) * d, sc = 0.6 + r() * r() * (up ? 3.2 : 2.2); if (!RU.shifted(x, z) || RU.built(x, z, 5) || this.coastAt(x, z) < 7 || this.pathDist(x, z) < 6 + sc || on.some((o) => Math.hypot(o[0] - x, o[1] - z) < (o[2] + sc) * 1.1)) continue; on.push(Object.assign([x, z, sc], { own: true })); } list.push(...on); }
    const mine = mulberry32(7717);
    { // the rock standing out of the cliffs of Redwater's cape, and what has come down to the foot of them
      const r = mulberry32(4211), P = PT.AT, on = []; for (let i = 0; i < 9000 && on.length < 150; i++) {
        const near = on.length && r() < 0.35 ? on[r() * on.length | 0] : null, by = near && near[2] > 1.7 ? near : null, a = r() * 6.283, d = by ? by[2] * (1 + r() * 1.6) : 84 + r() * 56, x = (by ? by[0] : P.x) + Math.cos(a) * d, z = (by ? by[1] : P.z) + Math.sin(a) * d, sc = by ? by[2] * (0.35 + r() * 0.4) : 1.8 + r() * r() * 3.4, c = this.coastAt(x, z); if (Math.max(Math.abs(x - P.x), Math.abs(z - P.z)) < 84 + sc || c < 0 || c > 30) continue;
        const w = 2.5, sl = Math.hypot(this.heightAt(x + w, z) - this.heightAt(x - w, z), this.heightAt(x, z + w) - this.heightAt(x, z - w)) / (2 * w), foot = c < 9; if (sc < 0.7 || sl < (foot ? 0.05 : 0.8) || sl > 1.6 || foot && r() < 0.6 || on.some((o) => Math.hypot(o[0] - x, o[1] - z) < (o[2] + sc) * (by ? 0.55 : 1.05))) continue;
        on.push(Object.assign([x, z, sc], { own: true, crag: !foot }));
      }
      list.push(...on);
    }
    const mats = [rockMaterial('moss', '#4c5630', 0.62), rockMaterial('snow', '#e4ecf2', 0.42), rockMaterial('sand', '#a98a5c', 0.8)], groups = new Map();
    const q = new THREE.Quaternion(), e = new THREE.Euler();
    // (the mountains' coming to rest made one stone a little larger, large enough for a throw of the dice it never had: without it, the rest of the island stays as it was)
    const grown = list[87];
    for (const stone of list) {
      const rng = stone.own ? mine : this.rng, [x, z, sc, tall] = stone, big = sc > 1.5 && stone !== grown; let y = this.heightAt(x, z) - sc * 0.25, hangs = false, lean = null; const y1 = y;
      if (!tall && this.biomeAt(x, z)[SNOW] > 0.3) { // bedded in where the ground is lowest under it, and none where it would stick out over a slope
        let low = y; for (let a = 0; a < 8; a++) low = Math.min(low, this.heightAt(x + Math.cos(a * Math.PI / 4) * sc, z + Math.sin(a * Math.PI / 4) * sc) - sc * 0.1); hangs = y - low > sc * 0.3; y = low;
      } else { // elsewhere it lies with the slope, sunk in by as much as the ground falls away from under it
        const w = sc * 0.8, gx = (this.heightAt(x + w, z) - this.heightAt(x - w, z)) / (2 * w), gz = (this.heightAt(x, z + w) - this.heightAt(x, z - w)) / (2 * w), sl = Math.hypot(gx, gz);
        if (sl > 0.22) { lean = new THREE.Vector3(-gx, 1, -gz).normalize(); const y0 = this.heightAt(x, z); let sag = 0; for (let a = 0; a < 8; a++) { const dx = Math.cos(a * Math.PI / 4) * sc, dz = Math.sin(a * Math.PI / 4) * sc; sag = Math.max(sag, y0 + gx * dx + gz * dz - this.heightAt(x + dx, z + dz)); } y -= Math.min(sag, sc * 0.5) + sc * 0.12 * Math.min(1, sl); hangs = !stone.crag && (sl > 1.15 || sag > sc * 0.75); if (stone.crag) { lean.set(-gx * 0.55, 1, -gz * 0.55).normalize(); y -= sc * 0.16 * Math.min(sl, 1.6); } }
      }
      let sy = sc * (0.7 + rng() * 0.5) * (stone.crag ? 1.35 : 1); if (tall) sy = tall + (lean ? (y1 - y) * 1.2 : 0); // (cover by a way in: always tall enough)
      q.setFromEuler(e.set(0, rng() * 6.28, 0)); const was = lean ? q.clone() : null; if (lean) q.premultiply(new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, lean));
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sc * (0.9 + rng() * 0.4), sy, sc * (0.9 + rng() * 0.4)));
      const b = this.dominantBiome(x, z), cols = BIOMES[b].cRocks, kind = Math.abs(Math.round(x * 13 + z * 7)) % 4, key = (b === SNOW ? 1 : b === DESERT ? 2 : 0) * 4 + kind, g = geos[kind];
      const gone = this.coastAt(x, z) < -9 || this.taken(x, z, sc);
      if (lean && !gone) { const n = m.clone(), size = new THREE.Vector3().setFromMatrixScale(m); this.reseat.push([this.rockColliders(g, n.compose(new THREE.Vector3(x, y1, z), was, size), x, z, y1), hangs ? null : [g, m, x, z, y]]); }
      if (hangs || gone) { rng(); if (big) rng(); continue; } // (or out on the bed of the sea)
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ m, c: cols[Math.floor(rng() * cols.length)].clone().multiplyScalar(0.8), x, z });
      if (!lean) this.rockColliders(g, m, x, z, y);
      if (big && rng() < 0.02 && this.coastAt(x, z) > 8) this.chestSpots.push({ pos: new THREE.Vector3(x + sc + 0.8, this.heightAt(x + sc + 0.8, z), z), rot: -Math.PI / 2 });
    }
    if (this.isle) { this.rockMats = mats; return; }
    // the stones of one stretch of country are one mesh, simpler the further off it is
    const errs = [0.012, 0.03, 0.07], lod = geos.map((g) => { const c = new THREE.BufferGeometry(); c.setAttribute('position', g.attributes.position); c.setAttribute('normal', g.attributes.normal); c.setIndex(g.index); return withLods(c, errs, true); }), beds = new Map(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
    for (const [key, entries] of groups) for (const en of entries) { const k = (key >> 2) + '|' + this.chunkOf(en.x, en.z); if (!beds.has(k)) beds.set(k, []); beds.get(k).push([lod[key % 4], en]); }
    for (const [k, stones] of beds) {
      const pos = [], nor = [], col = [], lists = [[], [], [], []]; let big = 0;
      for (const [g, { m, c }] of stones) {
        const P = g.attributes.position, N = g.attributes.normal, L = g.userData.lods, I = g.index.array, base = pos.length / 3; nm.getNormalMatrix(m); big = Math.max(big, m.getMaxScaleOnAxis());
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
        lists.forEach((l, q) => { let u = L[0]; for (const w of L) if (w.err <= (q ? errs[q - 1] : 0)) u = w; for (let i = u.start; i < u.start + u.count; i++) l.push(I[i] + base); });
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(lists.flat());
      let at = 0; g.userData.lods = lists.map((l, q) => { const o = { start: at, count: l.length, err: q ? errs[q - 1] * big : 0 }; at += l.length; return o; }); g.computeBoundingBox(); g.computeBoundingSphere();
      const mesh = layered(new THREE.Mesh(g, mats[+k[0]])), s = g.boundingSphere; mesh.castShadow = mesh.receiveShadow = true; this.scene.add(mesh); const [bx, bz] = k.split('|')[1].split(':').map((v) => (+v + 0.5) * CHUNK); const en = Object.assign(this.cull(mesh, s.center.x, s.center.z, s.radius), { side: true, sx: bx, sz: bz }); if (this.rec) this.rec.pieces.push({ e: en, mat: +k[0] }); this.horizon.stones(stones, bx, bz);
    }
  }

  // The way in to a base. Its ground is cleared all round, but not bare: from the treeline a line of
  // boulders leads up to the breach in the wall (the quiet way in, for who scouts it), each a short
  // dash from the last and off to one side or the other of it, so the guards at the wall do not see
  // down the line; the last of them stops short of the patrol walking round outside, so the final
  // run waits on him. The other side with no gate gets a few rocks, far apart: a harder way. The gate
  // side keeps its open ground, as an army would want it.
  approaches(list) {
    const ok = (x, z, r) => Math.abs(x) < HALF - 6 && Math.abs(z) < HALF - 6 && this.pathDist(x, z) > r + 2.5 && !this.inFootprint(x, z, r * 0.6)
      && !this.lakes.some((L) => Math.abs(x - L.x) < L.r * 2.6 && Math.abs(z - L.z) < L.r * 2.6 && this.lakeDist(L, x, z) < L.r * 1.15 + r);
    const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const p of this.pois) {
      if (!p.breach || p.fresh) continue; // (the fresh one has its own: HP.STONES)
      const H = p.half, gates = this.gatesOf(p), rng = mulberry32((Math.round(p.ox * 7919) ^ Math.round(p.oz * 104729) ^ 0x5bd1e995) >>> 0);
      // the guards' posts, and whether one could see a man crouched at e if no rock were there
      const posts = (p.base ? p.base.posts : []).map((q) => new THREE.Vector3(q.x, (q.y ?? this.heightAt(q.x, q.z)) + 1.6, q.z));
      const _e = new THREE.Vector3(), _d = new THREE.Vector3();
      const open = (e) => posts.filter((q) => { _d.subVectors(q, e); const L = _d.length(); if (L > 150) return false; _d.divideScalar(L); return !this.physics.raycast(e, _d, L - 0.6); });
      // a rock (x, z, radius r, top) between e and a post?
      const blocks = (x, z, r, top, e, q) => {
        const dx = q.x - e.x, dz = q.z - e.z, L2 = dx * dx + dz * dz, k = ((x - e.x) * dx + (z - e.z) * dz) / L2;
        if (k <= 0 || k >= 1) return false;
        const cx = e.x + dx * k - x, cz = e.z + dz * k - z;
        return cx * cx + cz * cz < r * r * 0.5 && e.y + (q.y - e.y) * k < top - 0.15;
      };
      const lane = (s, t, from, to, step, wide, sz) => {
        const [nx, nz] = SIDES[s], ux = -nz, uz = nx; // out from the wall, and along it
        let side = rng() < 0.5 ? -1 : 1;
        for (let d = from; d <= to; d += step * (0.8 + rng() * 0.4)) {
          // a few places for it, off to one side of the line; keep the one that hides the most
          let best = null;
          for (let c = 0; c < 12; c++) {
            const off = t + side * (wide[0] + rng() * (wide[1] - wide[0]));
            const x = p.x + nx * (H + d) + ux * off, z = p.z + nz * (H + d) + uz * off, sc = (sz[0] + rng() * (sz[1] - sz[0])) * (d < 26 ? 1.2 : 1); // bigger near the wall, where the towers look down
            if (!ok(x, z, sc * 1.1)) continue;
            const g = this.heightAt(x, z), tall = sc * 1.3, top = g - sc * 0.25 + tall * 0.72, r = sc * 1.05;
            // where a man would crouch: just behind it, away from the base
            const ax = x - p.x, az = z - p.z, al = Math.hypot(ax, az), ex = x + (ax / al) * (r + 0.6), ez = z + (az / al) * (r + 0.6);
            _e.set(ex, this.heightAt(ex, ez) + 1.0, ez);
            const see = open(_e), hid = see.filter((q) => blocks(x, z, r, top, _e, q)).length, score = see.length ? hid / see.length : 1;
            if (!best || score > best.score) best = { x, z, sc, tall, score };
          }
          side = -side;
          if (!best) continue;
          list.push([best.x, best.z, best.sc, best.tall]);
          if (rng() < 0.45) { const a = rng() * 6.28, r = best.sc * 1.3, x = best.x + Math.cos(a) * r, z = best.z + Math.sin(a) * r; if (ok(x, z, best.sc * 0.5)) list.push([x, z, best.sc * (0.45 + rng() * 0.2)]); } // a smaller one against it
        }
      };
      p.breach.cover = true;
      lane(p.breach.s, p.breach.t, 13, 46, 8, [1.5, 4.5], [1.9, 2.4]);
      const other = [0, 1, 2, 3].find((s) => s !== p.breach.s && !gates.has(s));
      if (other !== undefined) lane(other, (rng() - 0.5) * H, 16, 44, 13, [3, 9], [1.8, 2.2]);
    }
  }

  // What a boulder is to walk into and onto: its own upper surface as placed (rockField, physics.js). The circles round it
  // (one, or a row down a long one) only keep other things off it while the island is laid out.
  rockColliders(g, m, x, z, y) {
    const P = g.attributes.position, v = this._rv || (this._rv = new THREE.Vector3()), ground = this.heightAt(x, z) - 0.3;
    const pts = []; let top = -Infinity;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m);
      if (v.y < ground) continue; // buried: nothing to bump into
      pts.push(v.x - x, v.z - z); top = Math.max(top, v.y);
    }
    if (!pts.length) return;
    // the long way across, from the stretch and turn in the matrix
    const e = m.elements, lx = Math.hypot(e[0], e[2]), lz = Math.hypot(e[8], e[10]);
    const ux = lx >= lz ? e[0] / lx : e[8] / lz, uz = lx >= lz ? e[2] / lx : e[10] / lz;
    let along = 0, across = 0;
    for (let i = 0; i < pts.length; i += 2) { along = Math.max(along, Math.abs(pts[i] * ux + pts[i + 1] * uz)); across = Math.max(across, Math.abs(-pts[i] * uz + pts[i + 1] * ux)); }
    const off = along - across, centres = off > across * 0.15 ? [-off, 0, off] : [0];
    const r = centres.map(() => 0);
    for (let i = 0; i < pts.length; i += 2) {
      let best = 0, bd = Infinity;
      centres.forEach((c, k) => { const d = Math.hypot(pts[i] - ux * c, pts[i + 1] - uz * c); if (d < bd) { bd = d; best = k; } });
      r[best] = Math.max(r[best], bd);
    }
    const shape = { geo: g, m: m.clone() }; // what rays hit: the stone itself
    const c = rockField(g, m, x, z, (a, b) => this.heightAt(a, b) - 0.3); if (!c) return;
    c.kind = 'static'; c.shape = shape; c.round = centres.map((q, k) => ({ x: x + ux * q, z: z + uz * q, r: r[k], maxY: top })).filter((q) => q.r > 0.05);
    this.physics.add(c); return c;
  }

  treeGeometries() {
    const conv = (g) => (g.index ? g.toNonIndexed() : g);
    // rough shapes of the foliage, for what hides behind it
    const cones = [[2.4, 3.4, 3.6], [1.95, 3.0, 5.4], [1.45, 2.6, 7.0], [0.9, 2.0, 8.4]];
    const balls = [[2.5, 0, 5.4, 0], [1.9, 1.3, 4.6, 0.5], [1.8, -1.2, 4.8, -0.6], [1.6, 0.2, 6.7, -0.3]];
    // bare dead tree: crooked trunk with a few branches
    const dTrunk = new THREE.CylinderGeometry(0.14, 0.32, 5.2, 6); dTrunk.translate(0, 2.6, 0);
    const br = [];
    [[0.7, 3.4, 0.9, 1.6], [-0.6, 4.0, -0.8, 1.3], [0.3, 4.6, 0.5, 1.0], [-0.2, 2.6, -1.1, 1.2]].forEach(([dx, y, tilt, l], i) => {
      const c = new THREE.CylinderGeometry(0.05, 0.1, l, 5); c.translate(0, l / 2, 0);
      c.rotateZ(tilt); c.rotateY(i * 1.7); c.translate(dx * 0.2, y, 0); br.push(conv(c));
    });
    return {
      pine: { near: firGeometry, far: firFar, cones, r: 0.42, h: 11, sy: 1.1 },
      round: { near: () => leafyGeometry(balls), far: () => leafyFar(balls), balls, r: 0.42, h: 11, sy: 1 },
      dead: { trunk: dTrunk, fol: mergeGeometries(br), r: 0.35, h: 6, sy: 1 },
    };
  }

  buildTrees() {
    const rng = this.rng;
    const G = (this.treeGeo = this.treeGeometries());
    const pal = {
      pine: { [FOREST]: ['#4d7344', '#57804a', '#456b42', '#64874c', '#4a7550'], [SNOW]: ['#c3ced4', '#b3c0c8', '#46685a', '#c9d3d8', '#4f7565'], [AUTUMN]: ['#55703f', '#5f7a42', '#48663f'], [SWAMP]: ['#33502c', '#3e5c31'] },
      round: { [FOREST]: ['#5cb33e', '#6fc247', '#4fa23a', '#7ccd4f', '#e3a536'], [AUTUMN]: ['#e3a536', '#d9762e', '#c9452e', '#f2c04a', '#b5532a', '#8fb03e'], [SWAMP]: ['#4f6b2e', '#5d7a34', '#3e5a2a', '#6b7f3a'], [SNOW]: ['#cfdde4'], [DESERT]: ['#8a9a4a'] },
      dead: { any: ['#7b6a58'] },
    };
    const colorsFor = (kind, b) => (pal[kind][b] || pal[kind].any || pal[kind][FOREST]);
    
    const lists = { pine: [], round: [], dead: [] }; this.desertSpots = []; // (what grows in the desert is decided in desert.js)
    const step = 4.6;
    for (let x = -HALF + 4; x < HALF - 4; x += step) for (let z = -HALF + 4; z < HALF - 4; z += step) {
      if (Math.max(Math.abs(x), Math.abs(z)) > CORE && this.coastWas(x, z) < 8) continue; // (the sea)
      const px = x + (rng() - 0.5) * step * 0.9, pz = z + (rng() - 0.5) * step * 0.9;
      const w = this.biomeAt(px, pz);
      let dens = 0;
      for (let b = 0; b < NB; b++) dens += w[b] * BIOMES[b].trees;
      if (rng() > this.forestDensity(px, pz) * dens) continue;
      if (!this.isClear(px, pz, 2.5)) continue;
      // the dominant biome decides what kind of tree grows here
      let b = 0; for (let k = 1; k < NB; k++) if (w[k] > w[b]) b = k;
      let kind;
      if (b === DESERT) { rng(); kind = 'dead'; }
      else if (b === SNOW) kind = rng() < 0.92 ? 'pine' : 'dead';
      else if (b === SWAMP) kind = rng() < 0.35 ? 'dead' : rng() < 0.25 ? 'pine' : 'round';
      else if (b === AUTUMN) kind = rng() < 0.75 ? 'round' : 'pine';
      else kind = fbm(this.n3, px * 0.01, pz * 0.01, 2) + rng() * 0.6 > 0.18 ? 'pine' : 'round';
      const cols = colorsFor(kind, b);
      const fol = earthy(cols[Math.floor(rng() * cols.length)]);
      const y = this.heightAt(px, pz);
      const t = { x: px, z: pz, y, s: 0.8 + rng() * 0.6, rot: rng() * Math.PI * 2, type: kind, folCol: fol };
      if (this.coastAt(px, pz) < 15 + fbm(this.n2, px * 0.05, pz * 0.05, 2) * 12 || this.taken(px, pz, 2)) continue; // (nothing that tall on the beach, but the dice are thrown all the same)
      (b === DESERT ? this.desertSpots : lists[kind]).push(t); if (b === DESERT) this.trees.push(t);
    }

    // Trunk and leaves are one mesh: the per-tree colour only tints the (white) leaves.
    const white = new THREE.Color(1, 1, 1);
    this.leafMat = leafMaterial(true);
    const m4 = new THREE.Matrix4();
    for (const kind of Object.keys(lists)) {
      const list = lists[kind], geo = G[kind];
      if (!list.length) continue;
      const bole = BOLES[kind] || (BOLES[kind] = geo.trunk || (kind === 'pine' ? new THREE.CylinderGeometry(0.04, 0.24, 9, 6).translate(0, 4.2, 0) : new THREE.CylinderGeometry(0.13, 0.3, 4.6, 7).translate(0, 2.1, 0)));
      const entries = list.map((t) => ({ c: t.folCol, x: t.x, z: t.z, m: this.treeMatrix(t, m4).clone() }));
      const bare = { color: white, userData: { lay: LAY.bark } }; // (a dead tree is all bark)
      const join = (trunk, fol) => mergeGeometries([painted(trunk, bare), painted(fol, bare)]);
      this.horizon.plants(kind, entries); if (geo.near) this.plants(geo.near(), geo.far(), entries, 31, 260, null, plainFar(kind === 'pine' ? 'fir' : 'leafy'));
      else this.instanced(join(geo.trunk, geo.fol), vertexMat, entries);
      for (const t of list) {
        // walking: a round post a bit wider than the trunk; rays: the tapering trunk itself
        this.physics.add({ type: 'cyl', x: t.x, z: t.z, r: geo.r * t.s, minY: t.y - 1, maxY: t.y + geo.h * t.s, kind: 'tree', shape: { geo: bole, m: this.treeMatrix(t, m4).clone() } });
        this.trees.push(t);
        const s = t.s, sy = s * geo.sy, y = t.y - 0.25, co = Math.cos(t.rot), si = Math.sin(t.rot);
        for (const [r, h, cy] of geo.cones || []) this.physics.addLeaves(t.x, y + (cy - h / 2) * sy, t.z, r * s * 0.95, h * sy, true);
        for (const [r, bx, by, bz] of geo.balls || []) this.physics.addLeaves(t.x + (bx * co + bz * si) * s, y + by * sy, t.z + (bz * co - bx * si) * s, r * s * 0.93, r * sy * 0.93);
      }
    }

    // scattered world loot and chests between the named places
    let tries = 0, n = 0;
    const nLoot = 130, nChest = 30;
    while (n < nLoot && tries++ < nLoot * 40) {
      const [x, z] = this.spot(rng, 15);
      if (!this.isClear(x, z, 1) || this.coastWas(x, z) < 6) continue;
      if (this.physics.blockedAt(x, z, this.heightAt(x, z), 0.8)) continue;
      this.lootSpots.push(new THREE.Vector3(x, this.heightAt(x, z), z)); n++;
    }
    tries = 0; n = 0;
    while (n < nChest && tries++ < nChest * 190) {
      const [x, z] = this.spot(rng, 20);
      if (!this.isClear(x, z, 1) || this.coastWas(x, z) < 6) continue;
      if (this.physics.blockedAt(x, z, this.heightAt(x, z), 1.2)) continue;
      this.chestSpots.push({ pos: new THREE.Vector3(x, this.heightAt(x, z), z), rot: (rng() * 4 | 0) * Math.PI / 2 }); n++;
    }
    // ...and out in the wild, on every land there is: off the roads, well away from the bases and from each other. (Dice of their own: nothing else is moved by them.)
    const dice = mulberry32(60611), nor = new THREE.Vector3(); tries = 0; n = 0;
    while (n < 28 && tries++ < 9000) {
      const x = (dice() - 0.5) * 2 * (HALF - 40), z = (dice() - 0.5) * 2 * (HALF - 40), rot = dice() * Math.PI * 2, y = this.heightAt(x, z);
      if (this.coastWas(x, z) < 14 || y < SEA + 1 || this.inWater(x, z, y) || !this.isClear(x, z, 1.5) || this.pathDist(x, z) < 12 || this.normalAt(x, z, nor).y < 0.955 || this.friendly(x, z, 60)) continue;
      if (this.pois.some((p) => Math.hypot(p.x - x, p.z - z) < (p.half || p.r || 20) + 55) || this.chestSpots.some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 115) || this.physics.blockedAt(x, z, y, 1.2)) continue;
      this.chestSpots.push({ pos: new THREE.Vector3(x, y, z), rot, sure: true, wild: true }); n++;
    }
  }

  treeMatrix(t, out) {
    const q = this._tq || (this._tq = new THREE.Quaternion());
    const e = this._te || (this._te = new THREE.Euler());
    const s = t.s;
    q.setFromEuler(e.set(0, t.rot, 0));
    return out.compose(new THREE.Vector3(t.x, t.y - 0.25, t.z), q, new THREE.Vector3(s, s * (this.treeGeo[t.type].sy || 1), s));
  }
  buildUnderbrush() {
    const rng = this.rng;
    const q = new THREE.Quaternion(), e = new THREE.Euler();
    const pickBiome = (w) => { let b = 0; for (let k = 1; k < NB; k++) if (w[k] > w[b]) b = k; return b; };

    // bushes
    const bushes = [], tufts = [], up = new THREE.Vector3(0, 1, 0), nor = new THREE.Vector3(), lean = new THREE.Quaternion();
    let tries = 0;
    const nBush = Math.round(1030 * AREA);
    while (bushes.length + tufts.length < nBush && tries++ < nBush * 7) {
      const [x, z] = this.spot(rng, 6);
      const w = this.biomeAt(x, z), b = pickBiome(w);
      if (rng() > BIOMES[b].bushes / 1.4) continue;
      if (!this.isClear(x, z, 1)) continue;
      const sc = (0.8 + rng() * 0.9) * (b === DESERT ? 0.6 : 1);
      q.setFromEuler(e.set(0, rng() * 6, 0)); q.premultiply(lean.setFromUnitVectors(up, this.normalAt(x, z, nor))); // (it lies along the slope, or half of it would hang in the air)
      const cols = BIOMES[b].cBush, beach = (this.coastAt(x, z) < 11 || this.taken(x, z)) && { x, z, beach: true };
      if (b === DESERT) { rng(); tufts.push(beach || { x, z }); continue; } if (beach) { rng(); bushes.push(beach); continue; } // (counted, and taken out below)
      this.physics.addLeaves(x, this.heightAt(x, z) + sc * 0.35, z, sc * 1.25 * 0.94, sc * 0.85 * 0.94);
      bushes.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, this.heightAt(x, z) + sc * 0.35, z), q, new THREE.Vector3(sc * 1.25, sc * 0.85, sc * 1.25)), c: cols[Math.floor(rng() * cols.length)], x, z });
    }
    const inland = (e) => !e.beach; this.horizon.plants('bush', bushes.filter(inland)); this.plants(bushGeometry(), bushFar(), bushes.filter(inland), 24, 200, null, plainFar('bush'));
    this.dealing = false; buildDesert(this, this.desertSpots, tufts.filter(inland), DESERT); this.dealing = true;

    // how much grass grows where (the numbers drawn here also keep the rest of the island in place)
    this.dealing = true; let grass = this.isle ? 1e9 : 0;
    const N = Math.round(55000 * AREA * 0.75);
    tries = 0;
    while (grass < N && tries++ < N * 3) {
      const [x, z] = this.spot(rng, 6);
      const w = this.biomeAt(x, z), b = pickBiome(w);
      if (rng() > BIOMES[b].grass) continue;
      if (this.lakeAt(x, z, 1.0, true) || (this.inBase(x, z, 2) && !HP.built(x, z, 4) && !PT.built(x, z, 4) && !RU.built(x, z, 4))) continue;
      if (this.nearPath(x, z, 1.8)) continue;
      if (this.inFootprint(x, z) && !HP.built(x, z, 4) && !PT.built(x, z, 4) && !RU.built(x, z, 4)) continue;
      rng(); rng(); rng(); grass++;
    }
    this.dealing = false; if (this.isle) rng.at(this.isle.d.dice); else if (this.rec) this.rec.dice = rng.at();
    const [ground, fern, broad] = [0, 1, 2].map((q) => { const m = new Uint8Array(W1 * W1 * 4), a = this.isle && this.isle.get('map' + q); if (a) for (let i = 0; i < a.length; i++) m[i * 4 + 3] = a[i]; return m; }); if (this.rec) this.maps = [ground, fern, broad];
    for (let i = 0; i < W1 * W1; i++) for (let n = 0; n < 3; n++) ground[i * 4 + n] = fern[i * 4 + n] = broad[i * 4 + n] = Math.sqrt(Math.min(1, this.colors[i * 3 + n])) * 255;
    if (!this.isle) for (let iz = 0; iz < W1; iz++) for (let ix = 0; ix < W1; ix++) {
      const i = iz * W1 + ix, x = -HALF + ix * CS, z = -HALF + iz * CS, w = this.biomeAt(x, z);
      let k = 0;
      for (let b = 0; b < NB; b++) k += w[b] * Math.min(1, BIOMES[b].grass);
      if (k > 0.02) k *= smoothstep(1.6, 3.2, this.pathD[i]) * smoothstep(9, 21, this.coast[i]);
      if (k > 0.02 && (this.lakeAt(x, z, 1.02) || this.inBase(x, z, 2) || this.inFootprint(x, z, 0.5))) k = 0;
      if (RU.shifted(x, z)) { const s = RU.straw(x, z); if (s > 0 && !this.inFootprint(x, z, 0.5)) k = Math.max(k, s * smoothstep(1.6, 3.2, this.pathD[i]) * smoothstep(9, 21, this.coast[i]) * clamp(0.75 + 1.5 * fbm(this.n3, x * 0.06, z * 0.06, 2), 0.08, 1)); }
      // the undergrowth: ferns where the trees stand close and in the swamp, broad-leaved plants in patches between
      if (k > 0.02) {
        const wood = smoothstep(0.3, 0.8, this.forestDensity(x, z)), damp = w[FOREST] * (0.12 + 0.88 * wood) + w[SWAMP] * 0.9 + w[AUTUMN] * 0.4 * wood, q = fbm(this.n3, x * 0.07 + 5.2, z * 0.07 - 1.4, 2);
        fern[i * 4 + 3] = damp * smoothstep(-0.12, 0.2, q) * 255; broad[i * 4 + 3] = damp * smoothstep(0.1, -0.18, q) * 255;
      }
      const lum = (this.colors[i * 3] + this.colors[i * 3 + 1] + this.colors[i * 3 + 2]) / 3;
      ground[i * 4 + 3] = k * (1 - smoothstep(0.55, 0.75, lum)) * 255; // no grass through snow
    }
    this.grass = new Grass(this.heights, ground, W1, HALF);
    this.grassMap = ground; this.grassW = W1; this.grassCs = CS;
    this.scene.add(this.grass.mesh);
    const h = this.grass.hTex;
    this.under = [new Grass(this.heights, fern, W1, HALF, 900, { geo: fernGeometry(), tint: [0.055, 0.105, 0.022], hTex: h, seed: 31 }), new Grass(this.heights, broad, W1, HALF, 900, { geo: fernGeometry(true), tint: [0.06, 0.1, 0.03], hTex: h, seed: 53 })];
    for (const u of this.under) this.scene.add(u.mesh);

    // flowers
    const fcols = ['#e9e6dc', '#d9c25a', '#b98aa0', '#9a8bbd', '#e0ddd0'].map((x) => new THREE.Color(x));
    const flowers = [];
    const F = Math.round(2500 * AREA * 0.6);
    tries = 0; this.dealing = true;
    while (flowers.length < F && tries++ < F * 6) {
      const [x, z] = this.spot(rng, 6);
      const w = this.biomeAt(x, z), b = pickBiome(w);
      if (rng() > BIOMES[b].flowers) continue;
      if (!this.isClear(x, z, 0)) continue;
      if (this.forestDensity(x, z) > 0.75) continue;
      flowers.push({ m: new THREE.Matrix4().makeTranslation(x, this.heightAt(x, z) - 0.02, z), c: fcols[flowers.length % 5], x, z });
    }
    this.dealing = false; const bloom = []; // a few small heads on stems
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4, x = Math.cos(a) * 0.16 * Math.sqrt(i / 5), z = Math.sin(a) * 0.16 * Math.sqrt(i / 5), h = 0.2 + (i % 3) * 0.06;
      bloom.push(painted(new THREE.ConeGeometry(0.035, 0.02, 5).rotateX(Math.PI + (i - 2) * 0.2).translate(x, h, z), { color: new THREE.Color(1, 1, 1) }), painted(new THREE.ConeGeometry(0.008, h, 3, 1, true).translate(x, h / 2, z), { color: new THREE.Color('#3f4a22') }));
    }
    this.instanced(mergeGeometries(bloom), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), flowers.filter((f) => this.coastAt(f.x, f.z) > 17 && !this.taken(f.x, f.z)), { cast: false, receive: false, maxDist: 45 });
  }

  // Which faces are indoors: a point a few cm off the face, along its normal, inside a building's walls and
  // under its ceiling. So a wall's inner face is in, its outer face out; floors, ceilings and furniture in.
  // These are lit by the room's own light (see rooms.js).
  // How high up its building's outside wall each point is, 1 at the foot to 2 at the eaves (0: not such a wall)
  markWall(geo) {
    const P = geo.attributes.position, a = new Float32Array(P.count), w = geo.userData.wall, I = geo.attributes.indoor;
    if (w) for (let i = 0; i < P.count; i++) if (!I.getX(i)) a[i] = 1 + Math.min(1, Math.max(0, (P.getY(i) - w.y) / w.H));
    geo.setAttribute('hgt', new THREE.BufferAttribute(a, 1));
  }
  markIndoor(geo) {
    const n = geo.attributes.position.count, a = new Float32Array(n); // 0 outdoors; 1 + the building's number indoors
    geo.setAttribute('indoor', new THREE.BufferAttribute(a, 1));
    geo.computeBoundingBox(); const bb = geo.boundingBox;
    const hs = this.houses.filter((h) => h.maxX > bb.min.x - 0.5 && h.minX < bb.max.x + 0.5 && h.maxZ > bb.min.z - 0.5 && h.minZ < bb.max.z + 0.5 && h.top > bb.min.y && h.y0 < bb.max.y);
    if (!hs.length || !geo.attributes.normal) return;
    // judged per triangle, at its middle: a floor or ceiling slab runs under the walls, so its corners are
    // outside the room though the face is in it
    const P = geo.attributes.position.array, N = geo.attributes.normal.array, e = 0.06, I = geo.index ? geo.index.array : null;
    const tris = I ? I.length : n;
    for (let t = 0; t < tris; t += 3) {
      const i0 = I ? I[t] : t, i1 = I ? I[t + 1] : t + 1, i2 = I ? I[t + 2] : t + 2;
      if (a[i0] && a[i1] && a[i2]) continue;
      let x = 0, y = 0, z = 0;
      for (const i of [i0, i1, i2]) { x += P[i * 3] + N[i * 3] * e; y += P[i * 3 + 1] + N[i * 3 + 1] * e; z += P[i * 3 + 2] + N[i * 3 + 2] * e; }
      x /= 3; y /= 3; z /= 3;
      for (const h of hs) if (x > h.minX + 0.02 && x < h.maxX - 0.02 && z > h.minZ + 0.02 && z < h.maxZ - 0.02 && y > (h.over ?? h.y0) && y < h.top && (!h.under || y < h.under(x, z))) { a[i0] = a[i1] = a[i2] = 1 + this.houses.indexOf(h); break; }
    }
    // a face that shares corners with another room's, or with the outside: corners of its own, all three with its number (see surface.js)
    if (!I) return; const more = [], its = [];
    for (let t = 0; t < tris; t += 3) { const v = a[I[t + 2]]; for (let k = 0; k < 2; k++) if (a[I[t + k]] !== v) { more.push(I[t + k]); its.push(v); I[t + k] = n + more.length - 1; } }
    if (!more.length) return; if (n + more.length > 65535 && I instanceof Uint16Array) geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(I), 1));
    for (const k in geo.attributes) { const A = geo.attributes[k], s = A.itemSize, b = new A.array.constructor((n + more.length) * s); b.set(A.array); more.forEach((from, j) => { for (let q = 0; q < s; q++) b[(n + j) * s + q] = k === 'indoor' ? its[j] : A.array[from * s + q]; }); geo.setAttribute(k, new THREE.BufferAttribute(b, s, A.normalized)); }
  }
  async finalizeParts(pace) {
    if (this.isle) {
      const isle = this.isle, mats = [...this.matList.keys()], T = isle.get('things'); this.things = []; for (let i = 0; i < T.length; i += 6) this.things.push(T[i] > T[i + 1] ? null : [...T.subarray(i, i + 6)]);
      for (const i of isle.d.lit) roomLit(mats[i]); this.horizon.finish(this.scene); isle.raise(mats, this.rockMats); return;
    }
    const all = [...this.parts.values()], sum = all.reduce((n, p) => n + p.geos.length, 0); let done = 0;
    for (const { mat, geos, fine, own, nook, deep } of all) { // (each let go of as soon as it is joined: all of them twice over is more than an iPhone will hold)
      await pace.at(0.95 * done / sum); done += geos.length;
      if (!geos.length) continue;
      const lam = mat.isMeshLambertMaterial || mat.isMeshStandardMaterial || mat.isMeshPhongMaterial;
      for (const g of geos) plainly(g, false);
      if (this.rec && lam && !mat.transparent) (this.rec.lit || (this.rec.lit = new Set())).add(this.matList.get(mat));
      if (lam && !mat.transparent) { for (const g of geos) { this.markIndoor(g); this.markWall(g); } roomLit(mat); }
      for (const g of heaps(geos)) { // (lod.js: what is too small to see from where the camera is, is not drawn)
        const solid = lam && !mat.transparent && !fine && !own && !deep; if (solid) this.horizon.built(g, g.boundingSphere.center.x, g.boundingSphere.center.z, this.houses);
        const mesh = trimmed(new THREE.Mesh(pack(g), mat)), c = g.boundingSphere;
        mesh.castShadow = mesh.receiveShadow = !mat.transparent; if (nook && !SK.sunlit(nook)) mesh.castShadow = false; // sunlight comes in through glass
        this.scene.add(mesh);
        const e = this.cull(mesh, c.center.x, c.center.z, c.radius, nook && !SK.kept(nook) ? 120 : fine ? 140 : deep ? 230 : null); if (deep) e.deep = true; if (nook) { e.nook = nook; e.inner = !SK.kept(nook); } e.side = solid || !!mat.transparent && !mat.isMeshBasicMaterial; if (own) { const a = this.aparts[own - 1]; a.list.push(e); if (a.ship) { e.ship = true; e.side = false; } } if (this.rec) this.rec.pieces.push({ e, mat: this.matList.get(mat), fine, own, near: nook, deep }); if (!fine && !PHONE) e.walls = wallsFirst(mesh); // (a phone's chip sorts out by itself what hides what)
      }
      geos.length = 0;
    }
    this.parts.clear(); this.horizon.high = this.pois.filter((p) => p.sea).flatMap((p) => [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [0, 1], [1, 0], [0, -1], [-1, 0]].map(([a, b]) => [p.x + a * p.half, p.z + b * p.half, p.h + 28])); this.horizon.finish(this.scene);
  }

  // reach: how far off things are there in full (see horizon.js); zoom: through a magnifier
  update(dt, camPos, fogFar = 420, cam = null, reach = REACH, zoom = null) {
    if (cam && this.grass) { cam.updateMatrixWorld(); for (const g of [this.grass, ...this.under]) g.pick(cam, this.ground || (this.ground = (x, z) => this.heightAt(x, z))); }
    this.time += dt; this.eye = camPos; this.haze = fogFar;
    for (const fn of this.animated) fn(this.time);
    if (this.under) for (const u of this.under) { u.time.value = this.time; u.eye.value.set(camPos.x, camPos.z); u.mesh.visible = this.grassOn && u.geo.instanceCount > 0; }
    if (this.grass) { this.grass.time.value = (this.reedTime || {}).value = this.leafMat.userData.time.value = this.time; this.grass.eye.value.set(camPos.x, camPos.z); this.grass.mesh.visible = this.grassOn && this.grass.geo.instanceCount > 0; }
    this.skyUniforms.uTime.value = this.time;
    for (const u of this.waterUniforms) u.value = this.time;
    this.sky.position.copy(camPos);
    this.tend(camPos); const land = this.horizon; if (this.isle) this.isle.follow(camPos, reach); if (this.cullTick <= 0 || !!zoom !== this.zoomed) { this.zoomed = !!zoom; if (land.update(camPos, reach, zoom)) this.cullTick = 0; }
    for (const p of this.pictures) p.pick(camPos, fogFar, cam, land);
    // distance culling: anything beyond the fog (or its own draw distance) is skipped entirely
    // (checked every few frames; what is hidden leaves the scene so nothing has to walk over it)
    // the bunker under Hollow Point: not drawn from where none of it can be seen, and nothing else from inside it but near its doors
    const deep = HP.opensTo(camPos), lab = NR.opensTo(camPos), aboard = !!this.ship && !this.ship.down && SK.shutIn(camPos), shut = HP.shutIn(camPos) || NR.shutIn(camPos) || aboard; if (deep !== this.deepSeen || lab !== this.labSeen || shut !== this.shutIn) { this.deepSeen = deep; this.labSeen = lab; this.shutIn = shut; this.cullTick = 0; }
    if (this.ship) { if (cam) cam.updateMatrixWorld(); this.aboardLook(camPos, cam); }
    if (land.mesh) land.mesh.visible = land.treeMesh.visible = !shut && !this.inside; // (nor the island from afar)
    if (this.cullTick-- <= 0) { this.cullTick = 5; for (const c of this.culled) {
      const lim = c.maxDist ? Math.min(c.maxDist, fogFar) + c.r : c.side ? 1e4 : Math.min(c.obj.isMesh && c.r > 60 ? 1e4 : OUT, fogFar) + c.r, dx = c.x - camPos.x, dz = c.z - camPos.z;
      const d2 = dx * dx + dz * dz;
      const on = d2 < lim * lim && !(c.cell && !c.cell.on) && (c.deep ? (c.x < 0 ? lab : deep) : !shut || aboard && c.ship) && true && (!c.side || land.isNear(c.sx ?? c.x, c.sz ?? c.z));
      if (c.nook) { c.near = on; const was = c.on; this.show(c, on && this.nookOn(c)); if (c.walls) c.walls.visible = d2 < (WALLS + c.r) ** 2; if (was !== c.on && c.obj.castShadow) this.stirred++; continue; }
      c.obj.visible = on; if (c.walls) c.walls.visible = d2 < (WALLS + c.r) ** 2;
      if (on) { if (!c.obj.parent) this.scene.add(c.obj); } else if (c.obj.parent) this.scene.remove(c.obj);
      if (on !== c.on) { c.on = on; if (c.obj.castShadow && d2 < (75 + c.r) ** 2) { this.stirred++; this.passing++; } }
    } }
    if (this.cullTick === 5) { const L = this.about; L.length = 0; for (const c of this.culled) if (c.on || c.nook) L.push(c); }
    if (this.cullTick === 5) for (const m of this.movers) { const p = m.position; m.visible = (p.x - camPos.x) ** 2 + (p.z - camPos.z) ** 2 < (fogFar + 3) ** 2; }
  }
}
