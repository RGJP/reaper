// REAPER: open-world tactical shooter. Two operators, one island, an occupying private army.
import './quick.js';
import './places.js';
import { Lean, chipLost, meter, mark as noteAt, LEFT } from './lean.js';
import { BAKING, openIsle } from './isle.js';
import { PILOT } from './heli.js';
import { treesAhead } from './physics.js';
import { buzz, setHaptics } from './haptics.js';
import { makeCanopy } from './canopy.js';
import { missileMesh } from './airdefence.js';
import { Torches, beam, dropBeam, torchMats } from './torch.js';
import { glow, glintMat, LIGHT_MATS } from './lamps.js';
import * as THREE from 'three';
import { DIRECT, SHINE } from './look.js';
import { Helicopter } from './heli.js';
import { HEAT, chill } from './body.js';
import { ISLAND, mulberry32, lerp, clamp, damp, smoothstep } from './util.js';
import { World, HALF, glassU } from './world.js';
import { Underwater } from './underwater.js';
import { Physics } from './physics.js';
import { Recon } from './recon.js';
import { ViewModel } from './viewmodel.js';
import { Beat, PHONE, Perf, detail } from './perf.js';
import { Scope } from './scope.js';
import { Effects } from './effects.js';
import { Debris } from './debris.js';
import { Wreckage } from './wreckage.js';
import { Reflex } from './reflex.js';
import { BulletTime } from './bullettime.js';
import { WireCut } from './wirecut.js';
import { gridOf, AirSupport } from './airsupport.js';
import { Audio } from './audio.js';
import { HUD } from './hud.js';
import { Loot } from './loot.js';
import { Player } from './player.js';
import * as WEAPONS_MOD from './weapons.js';
import { roomU } from './rooms.js';
import { Post } from './post.js';
import { loadSoldier } from './sculpted.js';
import { CAMOS, loadOperators, wearCamo } from './operator.js';
import { camoFor } from './camofit.js';
import { loadDog } from './dog.js';
import { K9 } from './k9.js';
import { Wolf } from './wolf.js';
import { COLD, RIME, loadSky, loadSurfaces } from './surface.js';
import { Friendlies } from './bandit.js';
import { Raid } from './raid.js';
import { Extraction } from './extract.js';
import { Rockets } from './at4.js';
import { WEAPON_IDS, RARITY, updateRounds, clearRounds, caseGeo } from './weapons.js';
import { Gun } from './guns.js';
import { Car, buildBikeMesh } from './vehicle.js';
import { Weather } from './weather.js';
import { Campaign, loadSave, clearSave } from './campaign.js';
import { Supplies } from './supplies.js';
import { gustAt, loadPlants } from './flora.js';
import { loadDesert } from './desert.js';
import { AimAssist } from './aimassist.js';
import { FINALE } from './story.js';
import { Mate, bearing, MATE_DIVER } from './mate.js';
import { CharacterModel, DIVER_OUTFIT } from './character.js';
import { SeaMines } from './seamines.js';
import { SeaPatrols } from './seapatrol.js';
import { Boat, buildBoatMesh, floats, Wake } from './boat.js';
import { crateMesh } from './box.js';
import { jumpKit } from './jump.js';
import { DropShip } from './ship.js';
import { Stage } from './stage.js';
import { Opening } from './opening.js';
import { setupManual } from './manual.js';
import { Tutorial } from './tutorial.js';
import { TOUCH, TouchControls } from './touch.js'; import { Pad, XBOX } from './pad.js'; import { PAD, PAD_GROUPS, glyphs, fingers } from './padkeys.js';
import { lodLeft, lodReady, sortKinds, watch } from './lod.js';
import { Pace } from './pace.js';
import { HeadStart, Warmer } from './warm.js';
import { carryLess } from './carry.js';
import { AMP, SHARED, Shared, shareLight } from './shared.js';
import { BLEND, FAR, STILL, SunShadow, WIDE, WINDOW, slimMap } from './sunshadow.js';
import { REACH } from './horizon.js';
import { Skyline } from './skyline.js';
import { hashes } from './files.js'; import { tidy } from './keep.js';

// The player has a small, sharp shadow map of their own (see shadows()); it darkens the sunlight too. The sun's own is
// looked at through a window that follows the player (sunshadow.js). The second sun gives no light: it is there for its
// shadow map alone, so nothing is worked out for it (it used to cost every pixel two more looks at that map, for nothing).
{
  const C = THREE.ShaderChunk, swap = (a, b) => { if (!C.lights_fragment_begin.includes(a)) console.error('player shadow: three.js shader changed', a); C.lights_fragment_begin = C.lights_fragment_begin.replace(a, b); };
  const i = C.lights_fragment_begin.indexOf('directionalLight = directionalLights[ i ];'), call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', j = C.lights_fragment_begin.indexOf(call, i) + call.length;
  if (i < 0 || j < call.length) console.error('player shadow: three.js shader changed');
  C.lights_fragment_begin = C.lights_fragment_begin.slice(0, i) + '#if UNROLLED_LOOP_INDEX == 0 || NUM_DIR_LIGHT_SHADOWS < 2\n\t\t' + C.lights_fragment_begin.slice(i, j) + '\n\t\t#endif' + C.lights_fragment_begin.slice(j);
  swap('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;', `#if NUM_DIR_LIGHT_SHADOWS > 1
		if ( receiveShadow ) {
			directLight.color *= getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, 1.0, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
			vec4 here = vDirectionalShadowCoord[ i ]; float tile = floor( directionalLightShadow.shadowIntensity ), leaves = 0.0;
			vec2 win = abs( here.xy - vec2( directionalLightShadow.shadowIntensity - tile, directionalLightShadows[ 1 ].shadowIntensity ) ), rimA = abs( here.xy - 0.5 );
			float sunNear = 1.0, sunWide = 1.0, wayOut = max( max( win.x, win.y ) * ${(1 / WINDOW).toFixed(6)}, max( rimA.x, rimA.y ) * 2.01 );
			#ifdef SUN_GOING
			vec4 before = vec4( 0.0 ); leaves = shr.going.x; // (the map from a moment ago, as far as it is not gone yet: sunshadow.js)
			if ( leaves > 0.0 ) { before = sunPlaceBy( shr.goingAt ); vec2 rimB = abs( before.xy - 0.5 ); wayOut = max( wayOut, max( rimB.x, rimB.y ) * 2.01 ); }
			#endif
			#if NUM_DIR_LIGHT_SHADOWS > 2
			if ( wayOut > ${BLEND.toFixed(2)} ) { // (the wide map, for what lies further off: sunshadow.js)
				vec2 off = abs( vDirectionalShadowCoord[ 2 ].xy - vec2( directionalLightShadows[ 2 ].shadowIntensity, directionalLightShadows[ 2 ].shadowRadius ) ) * ${(2 * WIDE / FAR).toFixed(4)};
				float rim = max( off.x, off.y ); if ( rim < 1.0 ) sunWide = mix( getShadow( directionalShadowMap[ 2 ], directionalLightShadows[ 2 ].shadowMapSize, 1.0, directionalLightShadows[ 2 ].shadowBias, 1.0, vDirectionalShadowCoord[ 2 ] ), 1.0, smoothstep( 0.8, 1.0, rim ) );
			}
			#endif
			if ( wayOut <= 1.0 ) {
				here.x = ( here.x + tile ) / 3.0; sunNear = getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, 1.0, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, here );
				#ifdef SUN_GOING
				if ( leaves > 0.0 ) { before.x = ( before.x + shr.going.y ) / 3.0; sunNear = mix( sunNear, getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, 1.0, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, before ), leaves ); }
				#endif
				#if NUM_DIR_LIGHT_SHADOWS > 3
				if ( sunNear > 0.0 ) sunNear *= getShadow( directionalShadowMap[ 3 ], directionalLightShadows[ 3 ].shadowMapSize, 1.0, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 3 ] );
				#endif
			}
			directLight.color *= mix( sunNear, sunWide, smoothstep( ${BLEND.toFixed(2)}, 1.0, wayOut ) );
		}
		#endif`);
}
// Where a pixel lies in each of the sun's maps is worked out there, for the map it looks at, from its place in the view. three.js has every
// corner of every triangle hand it on instead, for all three maps: half of all that the corners hand on, and a phone's graphics chip
// writes that out to the main memory and reads it back, every frame, however few pixels there are.
{
  const C = THREE.ShaderChunk, cut = (k, a, b) => { if (!C[k].includes(a)) console.error('shadow places: three.js shader changed', k); C[k] = C[k].replaceAll(a, b); };
  cut('shadowmap_pars_vertex', 'uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];', ''); cut('shadowmap_pars_vertex', 'varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];', '');
  cut('shadowmap_vertex', 'shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );', ''); cut('shadowmap_vertex', 'vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;', '');
  cut('shadowmap_pars_fragment', 'varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];', 'uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];');
  C.lights_fragment_begin = C.lights_fragment_begin.replace(/vDirectionalShadowCoord\[ (\w) \]/g, (_, k) => `sunPlace( ${k === 'i' ? 'UNROLLED_LOOP_INDEX' : k} )`);
  const top = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'; cut('lights_fragment_begin', top, `#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	vec3 sunAt = ( vec4( - vViewPosition - viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz, sunOff = vec3( 0.0 );
	#ifndef FLAT_SHADED
	sunOff = ( vec4( normalize( vNormal ), 0.0 ) * viewMatrix ).xyz;
	#endif
	#define sunPlaceBy( m ) ( m * vec4( sunAt + sunOff * directionalLightShadows[ 0 ].shadowNormalBias, 1.0 ) )
	#define sunPlace( k ) ( directionalShadowMatrix[ k ] * vec4( sunAt + sunOff * directionalLightShadows[ k ].shadowNormalBias, 1.0 ) )
#endif
${top}`);
}
// Two steady, filtered samples per shadow instead of five scattered ones: cleaner edges, and far cheaper.
{
  // (found by the code itself: three.js as it is packed has no remarks left in it, and going by one of those this was never done at all)
  const C = THREE.ShaderChunk, five = /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;\s*shadow = \([\s\S]*?\) \* 0\.2;/; if (!five.test(C.shadowmap_pars_fragment)) console.error('shadow samples: three.js shader changed');
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(five,
    'shadow = ( texture( shadowMap, vec3( shadowCoord.xy + vec2( 0.6, 0.25 ) * radius, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - vec2( 0.6, 0.25 ) * radius, shadowCoord.z ) ) ) * 0.5;');
}
// Haze by how far off a thing is, not by how deep into the picture: the same all along the horizon.
THREE.ShaderChunk.fog_vertex = THREE.ShaderChunk.fog_vertex.replace('- mvPosition.z', 'length( mvPosition.xyz )');
shareLight(); carryLess();
const OWN = 2, CRAFT = 4; // render layers: of the player, and of what they ride (with whoever rides along)
// What changes every frame goes over to the graphics chip before any of the picture is drawn: handed over in the middle of it, a phone's
// may have to put aside all it has drawn so far. (The bones of the men here; which sides of the horizon show: see horizon.js.)
let ahead = null; THREE.Skeleton.prototype.onHand = function () { if (ahead && this.boneTexture) ahead.initTexture(this.boneTexture); }; // (places.js)

const QUALITY = PHONE ? { // (the same for every phone. pixels: no phone draws more of them than fill a Pixel 10, in all of its own; a screen finer than that is a little less than fully sharp, which nobody sees, and the memory it takes is the same)
  high: { ratio: 4, pixels: 2.7e6, shadow: 1536, grass: true, view: 0.9, post: true },
  balanced: { ratio: 4, pixels: 2.7e6, shadow: 1024, grass: true, view: 0.85, post: true },
  performance: { ratio: 4, pixels: 2.7e6, shadow: 1024, grass: true, view: 0.75 },
} : {
  high: { ratio: 4, pixels: 9e6, shadow: 2048, grass: true, view: 1, post: true },
  balanced: { ratio: 4, pixels: 9e6, shadow: 2048, grass: true, view: 1, post: true },
  performance: { ratio: 4, pixels: 9e6, shadow: 1024, grass: true, view: 0.8 },
};
// The hour the operation runs at: where the sun stands, its colour, and the tint of the sky and haze.
const TOD = {
  dawn: { dir: [0.8, 0.3, 0.52], sun: '#ffbf85', si: 3.5, sky: '#b4c4de', ground: '#5c5240', hi: 1.6, fog: '#f0c6a2', fk: 0.38, top: '#4b6c97', mid: '#d6b49d', exp: 1.08 },
  day: { dir: [0.45, 0.75, 0.35], sun: '#ffeccb', si: 3.7, sky: '#b9d2ee', ground: '#5d5640', hi: 1.2, fog: '#cfe7fa', fk: 0, top: '#3f6f9f', mid: '#93b1c8', exp: 1.05 },
  night: { dir: [-0.35, 0.62, 0.55], sun: '#a9bde0', si: 0.6, sky: '#55678a', ground: '#22282d', hi: 0.6, fog: '#0b1019', fk: 1, top: '#03070f', mid: '#0a1322', exp: 0.95, night: true, light: 0.1 },
  dusk: { dir: [-0.78, 0.26, -0.5], sun: '#ffa060', si: 3.4, sky: '#adb6d4', ground: '#584a3e', hi: 1.6, fog: '#e6a982', fk: 0.42, top: '#3c5585', mid: '#d59f84', exp: 1.08 },
};
// The weather: how much of the sun gets through, the haze it brings in, and what it does to eyes and ears.
const WX = {
  clear: { sun: 1, hemi: 1, fog: null, fk: 0, near: 1, far: 1, cover: 0, rain: 0, sight: 1, hear: 1 },
  overcast: { sun: 0.42, hemi: 1.0, exp: 0.96, fog: '#b8bec3', fk: 0.55, near: 0.75, far: 0.85, cover: 0.75, rain: 0, sight: 0.9, hear: 1 },
  rain: { sun: 0.25, hemi: 0.82, exp: 0.9, fog: '#9da6ac', fk: 0.7, near: 0.5, far: 0.65, cover: 1, rain: 1, sight: 0.72, hear: 0.6 },
};
// Left to itself the weather turns: clear, clouding over, then mostly rain, and back through cloud to clear. Seconds
// of play each lasts (a day is 20 minutes), and how long one takes to come in over the other.
const SPELL = { clear: [240, 420], overcast: [110, 200], rain: [150, 270] }, TURN = 50;
const spell = (k) => SPELL[k][0] + Math.random() * (SPELL[k][1] - SPELL[k][0]);
const wxNext = ({ is, was }) => (is !== 'overcast' ? 'overcast' : was === 'rain' ? (Math.random() < 0.8 ? 'clear' : 'rain') : Math.random() < 0.7 ? 'rain' : 'clear');
function wxBlend(a, b, k) {
  if (k >= 1 || a === b) return b; if (k <= 0) return a;
  const o = {}; for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) if (key !== 'fog') { const d = key === 'exp' ? 1 : 0, x = a[key] ?? d; o[key] = x + ((b[key] ?? d) - x) * k; }
  o.fog = a.fog && b.fog ? '#' + _ca.set(a.fog).lerp(_cb.set(b.fog), k).getHexString() : a.fog || b.fog; return o; // (clear air has no haze of its own)
}
// the little picture of the weather beside the clock
const CLOUD = (y) => `<path d="M7 ${y + 9}a4 4 0 0 1-.4-8 5.6 5.6 0 0 1 10.8-1.2A4.6 4.6 0 0 1 17.6 ${y + 9}z"/>`;
const SKY = {
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
  moon: '<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/>', cloud: CLOUD(9),
  rain: CLOUD(5) + '<path d="M8.5 17.5l-1.2 3M12.5 17.5l-1.2 3M16.5 17.5l-1.2 3"/>', snow: CLOUD(5) + '<path d="M8 18.5v.01M12 18.5v.01M16 18.5v.01M10 21.3v.01M14 21.3v.01" stroke-width="2.4"/>',
};
// The day in key frames (hour, preset); in between, the light is blended from the two either side.
const DAY = [[0, 'night'], [4.8, 'night'], [6.6, 'dawn'], [9, 'day'], [15.5, 'day'], [18.4, 'dusk'], [20, 'night'], [24, 'night']];
const _ca = new THREE.Color(), _cb = new THREE.Color();
// Where the sun (or the moon) stands at any hour: through the same places as in those, but always at the same pace, a quarter of a degree a
// second. Going by the key frames it stood still for half the day and then swept over the sky in a minute or two.
const ARC = [[6.6, 'dawn'], [9.5, 'day'], [18.4, 'dusk'], [24.2, 'night'], [30.6, 'dawn']].map(([h, k]) => [h, new THREE.Vector3(...TOD[k].dir).normalize()]);
function sunAt(h, to) {
  h = ((h % 24) + 24) % 24; if (h < ARC[0][0]) h += 24; let i = 0; while (i < ARC.length - 2 && ARC[i + 1][0] <= h) i++;
  const [h0, a] = ARC[i], [h1, b] = ARC[i + 1], k = (h - h0) / (h1 - h0), w = a.angleTo(b), s = Math.sin(w);
  return to.copy(a).multiplyScalar(Math.sin((1 - k) * w) / s).addScaledVector(b, Math.sin(k * w) / s).normalize();
}
function todAt(h) {
  h = ((h % 24) + 24) % 24;
  let i = 0; while (DAY[i + 1][0] <= h) i++;
  const [h0, a0] = DAY[i], [h1, b0] = DAY[i + 1], a = TOD[a0], b = TOD[b0], k0 = (h - h0) / (h1 - h0), k = k0 * k0 * (3 - 2 * k0);
  if (a === b) return a;
  const o = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[key], y = b[key];
    if (Array.isArray(x)) o[key] = x.map((v, n) => v + (y[n] - v) * k);
    else if (typeof x === 'string') o[key] = '#' + _ca.set(x).lerp(_cb.set(y), k).getHexString();
    else if (key === 'night') o.night = (a.light ?? 1) + ((b.light ?? 1) - (a.light ?? 1)) * k < 0.45;
    else o[key] = (x ?? (key === 'light' ? 1 : 0)) + ((y ?? (key === 'light' ? 1 : 0)) - (x ?? (key === 'light' ? 1 : 0))) * k;
  }
  o.night = (o.light ?? 1) < 0.45;
  return o;
}
const DEFAULTS = { supplies: true, camo: 'multicam', weather: 'dynamic', tod: 'cycle', sens: 1, ads: TOUCH ? 0.64 : 0.7, raw: true, quality: 'high', fps: false, fov: 78, volume: 0.7, ambience: 0.5, difficulty: 'normal', touchSens: 1.6, aimAssist: true, haptics: true, subtitles: true, hud: 1, uiSize: XBOX ? 1.25 : 1, padSens: 1, padDead: 0.12, padInvert: false, padIcons: 'auto' };
// Bumped when the defaults change in a way every player should get once: saved settings from before
// are moved onto the new defaults for those keys (choices made afterwards are kept).
const SETTINGS_REV = 7, REV_KEYS = { 2: { difficulty: 'easy', quality: 'high' }, 3: { tod: 'cycle' }, 4: TOUCH ? { touchSens: 1.6, ads: 0.64 } : {}, 5: { difficulty: 'normal', tod: 'cycle' }, 7: { subtitles: true } };
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('reaper-settings') || '{}'), rev = saved.rev || 1;
    for (let r = rev + 1; r <= SETTINGS_REV; r++) Object.assign(saved, REV_KEYS[r] || {});
    if (rev < 6 && saved.weather === 'clear') delete saved.weather; // (that was only the old default; overcast or rain was somebody's choice)
    saved.rev = SETTINGS_REV;
    for (const s of SETTINGS) if (s.k in saved) { // (one of the wrong kind, from an old version or a hand: as it comes)
      const v = saved[s.k], ok = s.type === 'range' ? typeof v === 'number' && v >= s.min && v <= s.max : s.type === 'select' ? s.opts.some((o) => o[0] === v) : typeof v === 'boolean'; if (!ok) delete saved[s.k];
    }
    for (const k of ['gainNv', 'gainTh']) if (k in saved && !(Math.abs(saved[k]) <= 5)) delete saved[k]; // (how bright the goggles were turned)
    return { ...DEFAULTS, ...saved };
  } catch (e) { return { ...DEFAULTS, rev: SETTINGS_REV }; }
}
// (where the browser keeps nothing, or has no room left, they hold until the page is closed)
const keepSettings = (st) => { try { localStorage.setItem('reaper-settings', JSON.stringify(st)); } catch (e) { /* storage full or blocked */ } };
// One spec drives both the main-menu and the pause-menu settings panels.
const SETTINGS = [
  { k: 'difficulty', group: 'Gameplay', label: 'Difficulty', type: 'select', opts: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['realistic', 'Realistic (few hits kill, both ways)']] },
  { k: 'camo', group: 'Gameplay', label: 'Camouflage (you and Reaper 2)', type: 'select', opts: CAMOS },
  { k: 'supplies', group: 'Gameplay', label: 'Water, food and rest on the maps', type: 'check' },
  { k: 'touchSens', group: 'Mouse & aim', only: 'touch', label: 'Look sensitivity', type: 'range', min: 0.2, max: 3, step: 0.01, fmt: (v) => v.toFixed(2) },
  { k: 'sens', group: 'Mouse & aim', only: 'mouse', label: 'Mouse sensitivity', type: 'range', min: 0.1, max: 3, step: 0.01, fmt: (v) => v.toFixed(2) },
  { k: 'ads', group: 'Mouse & aim', label: 'Aim-down-sights sensitivity', type: 'range', min: 0.2, max: 1.5, step: 0.01, fmt: (v) => v.toFixed(2) },
  { k: 'aimAssist', group: 'Mouse & aim', only: 'touch', label: 'Aim assist', type: 'check' },
  { k: 'haptics', group: 'Mouse & aim', only: 'touch', label: 'Vibration (shots, hits, blasts)', type: 'check' },
  { k: 'padSens', group: 'Controller', only: 'pad', label: 'Look sensitivity', type: 'range', min: 0.2, max: 3, step: 0.01, fmt: (v) => v.toFixed(2) },
  { k: 'padDead', group: 'Controller', only: 'pad', label: 'Stick dead zone (more, if the view drifts)', type: 'range', min: 0.03, max: 0.4, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` },
  { k: 'padInvert', group: 'Controller', only: 'pad', label: 'Invert up and down', type: 'check' },
  { k: 'aimAssist', group: 'Controller', only: 'mouse', label: 'Aim assist (controller only)', type: 'check' },
  { k: 'haptics', group: 'Controller', only: 'mouse', label: 'Vibration', type: 'check' },
  { k: 'padIcons', group: 'Controller', only: 'pad', label: 'Button symbols', type: 'select', opts: [['auto', 'Automatic'], ['ps', 'PlayStation'], ['xbox', 'Xbox']] },
  { k: 'fov', group: 'Mouse & aim', label: 'Field of view', type: 'range', min: 60, max: 100, step: 1, fmt: (v) => `${Math.round(v)}°` },
  { k: 'volume', group: 'Display & sound', label: 'Volume', type: 'range', min: 0, max: 1, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` },
  { k: 'ambience', group: 'Display & sound', label: 'Ambience volume (wind, birds, insects)', type: 'range', min: 0, max: 1, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` },
  { k: 'raw', group: 'Mouse & aim', only: 'mouse', label: 'Raw mouse input (no OS acceleration)', type: 'check' },
  { k: 'weather', group: 'World', label: 'Weather', type: 'select', opts: [['dynamic', 'Changing weather'], ['clear', 'Clear'], ['overcast', 'Overcast'], ['rain', 'Rain']] },
  { k: 'tod', group: 'World', label: 'Time of day', type: 'select', opts: [['cycle', 'Day and night cycle'], ['dawn', 'Dawn'], ['day', 'Midday'], ['dusk', 'Dusk'], ['night', 'Night']] },
  { k: 'hud', group: 'Display & sound', label: 'HUD opacity', type: 'range', min: 0.1, max: 1, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` },
  { k: 'uiSize', group: 'Display & sound', only: 'mouse', label: 'Size of the HUD and menus', type: 'range', min: 0.8, max: 1.5, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
  { k: 'quality', group: 'Display & sound', label: 'Graphics', type: 'select', opts: [['high', 'High'], ['balanced', 'Balanced'], ['performance', 'Performance']] },
  { k: 'subtitles', group: 'Display & sound', label: 'Subtitles for what the guards shout', type: 'check' },
  { k: 'fps', group: 'Display & sound', label: 'Show FPS', type: 'check' },
];
const GROUPS = ['Gameplay', 'World', 'Mouse & aim', 'Controller', 'Display & sound'];
function settingsHTML() {
  const row = (d) => {
    let ctl;
    if (d.type === 'range') ctl = `<input data-set="${d.k}" type="range" min="${d.min}" max="${d.max}" step="${d.step}" /><em data-val="${d.k}"></em>`;
    else if (d.type === 'check') ctl = `<input data-set="${d.k}" type="checkbox" />`;
    else ctl = `<select data-set="${d.k}">${d.opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
    return `<label><span>${d.label}</span>${ctl}</label>`;
  };
  const mine = (d) => !d.only || d.only === 'pad' || d.only === (TOUCH ? 'touch' : 'mouse');
  return GROUPS.filter((gr) => SETTINGS.some((d) => d.group === gr && mine(d))).map((gr) => `<div class="sgroup"><h4>${TOUCH && gr === 'Mouse & aim' ? 'Aim' : gr}</h4>${SETTINGS.filter((d) => d.group === gr && mine(d)).map(row).join('')}</div>`).join('')
    + '<p class="credit">Diver breathing: “Laitesukellus, kuplat” by YleArkisto (Finnish Broadcasting Company), freesound.org/s/349215, CC BY 4.0, cut and cleaned up.</p>';
}
// Controls by what they are for, drawn as key caps.
const CONTROL_GROUPS = [
  ['Movement', [['W A S D', 'move'], ['Space', 'jump · vault · climb · lying or crouched: up one step'], ['Shift', 'sprint'], ['C / Ctrl', 'crouch'], ['X', 'prone'], ['0', 'hide under a crate · keep still when they look'], ['In water', 'C dives · swim where you look · Space up'], ['Q', 'swap shoulder']]],
  ['Combat', [['LMB', 'fire: without the sights, at the white dot · use item'], ['RMB', 'aim down sights'], ['Q / E', 'lean while aiming'], ['T', 'aiming: mark for your teammate · again: execute'], ['Y', 'clear the mark'], ['G', 'aiming: the dog harasses him · again: call him back'], ['Middle mouse', 'aiming at a man further off: the dog kills him'], ['R', 'reload'], ['9 / K', 'C4 · detonate it'], ['Z', 'semi / full auto'], ['F', 'frag: hold to aim, release'], ['Mouse 3', 'from behind: hold him up and tie his hands · face to face: knife'], ['V', 'from behind: knife takedown'], ['G', 'from behind: drag him off, again: knock out · drag a body'], ['E', 'at a chain-link fence: cut a way through']]],
  ['Recon & kit', [['Aim / drone', 'enemies get marked on the map'], ['N', 'recon drone'], ['G', 'drone: hold 2 s for air support, let go to cancel'], ['T', 'drone: hold 2 s to send three of BANDIT\'s men in'], ['X · E', 'drone: hold to explode · EMP on a generator close by'], ['L', 'nods · thermal'], ['[ ]', 'their gain: darker · brighter'], ['1 – 5', 'rifle · SMG · DMR · pistol · AT4'], ['V', 'MK18 magnifier in / out'], ['H', 'helicopter beside you'], ['U', 'injured: apply a bandage'], ['I', 'broken plate: replace it'], ['6 7 8', 'frag · smoke · flashbang'], ['9', 'C4: sticks to anything'], ['-', 'bullet casing: throw it to draw a guard']]],
  ['Vehicles', [['E', 'interact · drive · fly'], ['B', 'call the motorbike'], ['P', '4x4 beside you'], ['O', 'boat on the nearest water'], ['Heli', 'mouse heading · Space / C up, down'], ['Chute', 'Space opens · A / D steer · W nosedive · S brake']]],
  ['Interface', [['M', 'map · click a site to activate its mission, wheel to zoom'], ['J', 'mission briefing'], ['Esc', 'pause']]],
  ['Controller', [['PlayStation / Xbox', 'plug it in and press any button: this page then shows what each one does']]],
];
// The same, for a touch screen.
const TOUCH_GROUPS = [
  ['Movement', [['Left thumb', 'move: touch anywhere on the left'], ['Push out', 'past the ring to sprint'], ['▲', 'jump · vault · climb · lying or crouched: up one step'], ['▼', 'crouch · again for prone · again to stand'], ['In water', '▼ dives · swim where you look · ▼ ▲ down, up']]],
  ['Combat', [['Right thumb', 'look: drag anywhere on the right'], ['Fire', 'hold to fire, drag to aim · without the sights, at the white dot'], ['Detonate', 'sets off all the C4 planted'], ['Air support', 'in the drone: hold 2 s for mortars on the red circle, let go to cancel'], ['Ambush', 'in the drone: hold 2 s to send three of BANDIT\'s men to the green circle'], ['Explode · EMP', 'in the drone: hold to set it off as a charge · cut the power at a generator close by'], ['Aim', 'aim down sights on / off'], ['Mark', 'aiming: your teammate holds on him'], ['Exec', 'he shoots · so does firing yourself · ✕ clears it'], ['Reload', 'reload'], ['Hold up', 'shows behind an unaware man: he drops his rifle, you tie his hands and put him on the ground'], ['Knife', 'shows behind an unaware man or face to face with one'], ['Cut', 'shows at a chain-link fence: cuts a way through']]],
  ['Kit', [['Hotbar', 'tap a slot to switch'], ['Use', 'pick up · drive · hold to open'], ['Injured', 'tap or hold the red tag to apply a bandage'], ['Broken plate', 'tap or hold the orange tag to replace it'], ['Drag', 'behind a man: take him by the neck, then knock him out'], ['Grab', 'drag a body'], ['2×', 'MK18 magnifier in / out'], ['Nods / Drone', 'under the minimap'], ['G− G+', 'nods on: darker · brighter, hold to run on'], ['⋯', 'bike, 4x4, boat, helicopter, box, fire mode and the rest'], ['Box', 'hide under a crate: keep still when they look · fire or aim throws it off']]],
  ['Vehicles', [['Use', 'get in · get out'], ['Driving', 'left thumb: gas, reverse and steering · past the ring for full speed · ▲ brakes'], ['Helicopter', '▲ ▼ up, down · left thumb moves · right thumb turns'], ['Parachute', '▲ opens it · left thumb steers · push up to dive, all the way to nosedive, pull down to brake']]],
  ['Interface', [['Minimap', 'every enemy and what he can see · tap for the map'], ['Map', 'tap a site to activate its mission, pinch to zoom, tap the map to close'], ['Objective', 'tap for the briefing'], ['II', 'pause']]],
  ['Controller', [['PlayStation / Xbox / Razer', 'connect it and press any button: this page then shows what each one does, and the buttons on the screen go away']]],
];
function controlsHTML() {
  const CONTROL_GROUPS_ = fingers() ? TOUCH_GROUPS : PAD.on ? PAD_GROUPS : CONTROL_GROUPS;
  const keys = (k) => k.split(' / ').map((x) => `<kbd>${glyphs(x)}</kbd>`).join('<i>/</i>');
  return CONTROL_GROUPS_.map(([gr, rows]) => `<div class="cgroup"><h4>${gr}</h4>${rows.map(([k, v]) => `<div class="crow"><span class="keys">${keys(k)}</span><span>${glyphs(v)}</span></div>`).join('')}</div>`).join('');
}


class Input {
  constructor(dom) {
    this.keys = new Set(); this.pressed = new Set();
    this.mouse = { l: false, r: false, m: false }; this.mPressed = { l: false, r: false };
    this.dx = 0; this.dy = 0; this.wheel = 0; this.locked = false;
    this.padKeys = new Set(); this.mx = this.my = 0; this.push = 1; this.free = false; // the controller (pad.js): the keys it holds down, its left stick and how far that is pushed; free: playing without the mouse caught by the page
    addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    // Raw pointer deltas. 'pointerrawupdate' fires at the mouse's polling rate (not throttled to the
    // frame rate) where supported; fall back to mousemove otherwise.
    this.lastMag = 0;
    const onMove = (e) => {
      if (!this.locked || this.free || TOUCH) return;
      const mx = e.movementX, my = e.movementY;
      const mag = Math.abs(mx) + Math.abs(my);
      // drop the occasional bogus spike some browsers emit right after locking
      if (mag > 400 && this.lastMag < 60) { this.lastMag = mag; return; }
      this.lastMag = mag;
      this.dx += mx; this.dy += my;
    };
    if ('onpointerrawupdate' in window) addEventListener('pointerrawupdate', onMove);
    else addEventListener('mousemove', onMove);
    addEventListener('mousedown', (e) => {
      if (!this.locked || this.free || TOUCH) return;
      if (e.button === 0) { this.mouse.l = true; this.mPressed.l = true; }
      if (e.button === 2) { this.mouse.r = true; this.mPressed.r = true; }
      if (e.button === 1) { this.pressed.add('MouseMiddle'); this.mouse.m = true; e.preventDefault(); }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.l = false; if (e.button === 2) this.mouse.r = false; if (e.button === 1) this.mouse.m = false; });
    addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => { this.keys.clear(); this.mouse.l = this.mouse.r = this.mouse.m = false; });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom; this.free = false;
      if (!this.locked) { this.mouse.l = this.mouse.r = this.mouse.m = false; this.keys.clear(); }
    });
  }
  down(c) { return this.keys.has(c) || this.padKeys.has(c); }
  // W against S, D against A: the keys, or as far as the stick is pushed
  axis(pos, neg) { const k = (this.keys.has(pos) ? 1 : 0) - (this.keys.has(neg) ? 1 : 0); return k || { KeyW: this.my, KeyS: -this.my, KeyD: this.mx, KeyA: -this.mx }[pos] || 0; }
  hit(c) { return this.pressed.has(c); }
  endFrame() { this.pressed.clear(); this.mPressed.l = this.mPressed.r = false; this.dx = this.dy = 0; this.wheel = 0; }
}

class Game {
  // Build everything a piece at a time, so the loading screen can show how far along it is.
  async boot() {
    const pace = new Pace(), coming = openIsle(import.meta.env.BASE_URL); // (the island first: nothing can be begun without it)
    const men = Promise.all([loadSoldier(import.meta.env.BASE_URL), loadOperators(import.meta.env.BASE_URL, loadSettings().camo), loadDog(import.meta.env.BASE_URL)]); // (what his own side look like: the player is made of it)
    await pace.step('start', 'Charting the island');
    this.save = loadSave(); // (the island is the same for everybody; who and what is on it goes by the campaign's own dice)
    this.rng = mulberry32(ISLAND);
    this.time = 0;
    this.state = 'menu'; this.coming = []; // (see later())

    this.settings = loadSettings();
    const screenAA = DIRECT; // (a phone draws straight onto the screen, look.js; elsewhere post.js has its own)
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: screenAA, depth: screenAA, powerPreference: 'high-performance' })); meter(r.getContext()); this.shared = new Shared(r); // (lights and haze: once a picture, not once a shader)
    r.setSize(innerWidth, innerHeight);
    r.debug.checkShaderErrors = /[?&]debug/.test(location.search); // (asking after each one costs time)
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    document.getElementById('app').appendChild(r.domElement);
    // The graphics card can be taken from a game in the background, and everything on it is gone. Start again from the save
    // as soon as it is looked at (once: a card that keeps failing is left to three.js to bring back).
    r.domElement.addEventListener('webglcontextlost', () => { chipLost();
      let last = 0; try { last = +sessionStorage.getItem('reaper_lost') || 0; } catch (e) { /* private browsing */ } if (Date.now() - last < 30000) return;
      try { if (this.campaign && this.state !== 'menu') this.campaign.store(); } catch (e) { console.error(e); }
      const go = () => { if (document.hidden) return; try { sessionStorage.setItem('reaper_lost', Date.now()); } catch (e) { /* */ } location.reload(); };
      document.addEventListener('visibilitychange', go); setTimeout(go, 300);
    });
    this.post = new Post(r, screenAA); // bloom, grade and finish (High and Balanced): see post.js

    this.scene = new THREE.Scene(); watch(this.scene);
    this.scene.fog = new THREE.Fog('#cfe7fa', 90, 420); if (this.post) this.post.fog = this.scene.fog;
    this.camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, 0.1, 3000);

    const hemi = (this.hemi = new THREE.HemisphereLight('#cfe0f0', '#6d6a4c', 1.55));
    this.scene.add(hemi);
    const sun = (this.sun = new THREE.DirectionalLight('#fff1d6', 2.6));
    sun.castShadow = true;
    { const n = (QUALITY[this.settings.quality] || QUALITY.balanced).shadow; sun.shadow.mapSize.set(n, n); }
    const sc = sun.shadow.camera;
    sun.shadow.autoUpdate = false; // refreshed every few frames, see frame()
    sc.left = -50; sc.right = 50; sc.top = 50; sc.bottom = -50; sc.near = 1; sc.far = 400;
    sun.shadow.bias = -0.0001; sun.shadow.normalBias = 0.05; // (4 cm along the light: any more, and there is a strip of sun between a thing and its shadow)
    this.sunDir = new THREE.Vector3(0.45, 0.75, 0.35).normalize();
    this.scene.add(sun); this.scene.add(sun.target);
    // a second, lightless sun draws only the player's shadow, every frame
    const own = (this.ownSun = new THREE.DirectionalLight('#fff', 0)), oc = own.shadow.camera;
    own.castShadow = true; own.shadow.mapSize.set(512, 512); own.shadow.map = slimMap(512);
    oc.left = oc.bottom = -4; oc.right = oc.top = 4; oc.near = 1; oc.far = 60;
    own.shadow.bias = -0.0005; own.shadow.normalBias = 0.02;
    oc.layers.set(OWN); oc.layers.enable(CRAFT); this.camera.layers.enable(OWN); this.camera.layers.enable(CRAFT); this.camera.layers.enable(STILL);
    this.scene.add(own); this.scene.add(own.target);
    // and a third the shadows of all that stands further off (sunshadow.js)
    const wide = new THREE.DirectionalLight('#fff', 0); wide.castShadow = true; this.scene.add(wide);
    // and a fourth those of all that moves
    const move = new THREE.DirectionalLight('#fff', 0); move.castShadow = true; this.scene.add(move);

    const Q = QUALITY[this.settings.quality] || QUALITY.balanced, head = new HeadStart(r, this.post, !!Q.post, this.scene, this.camera); pace.early = BAKING ? () => {} : () => head.ask(this.scene);
    const surf = Promise.all([loadSurfaces(import.meta.env.BASE_URL, this.settings.quality === 'performance'), loadPlants(import.meta.env.BASE_URL), loadDesert(import.meta.env.BASE_URL), loadSky(import.meta.env.BASE_URL)]); // the scanned surfaces, fetched while the island is built
    await pace.fetching(Promise.all([coming, lodReady, men])); await Promise.all([lodReady, men]); this.world = new World(this.scene, this.rng); await this.world.build(pace); this.sunShadow = new SunShadow(r, sun, this.world, own, () => [this.player.model.root, this.ownRide, this.ownMate], wide, move);
    this.weather = new Weather(this.scene);
    this.physics = new Physics(this.world);
    pace.early(); await this.world.populate(this.physics, pace); pace.early(); if (this.save.seed !== ISLAND) this.rng = mulberry32(this.save.seed);
    if (BAKING) { const { bake } = await import('./islebake.js'); await bake(this.world).then(() => console.log('BAKE done'), (e) => console.log('BAKE failed ' + e.stack)); return; }
    await pace.step('supplies', 'Stocking supplies');
    this.film = new BulletTime(this); this.effects = new Effects(this.scene); this.effects.blasts.g = this; this.rockets = new Rockets(this); this.effects.ground = (x, z, y) => this.physics.groundAt(x, z, y + 0.5, 0.05); this.effects.sea = (x, z, y) => this.world.waterLevel(x, z, y); this.debris = new Debris(this); this.wreckage = new Wreckage(this); this.reflex = new Reflex(this); this.real = 0; this.wire = new WireCut(this);
    // a blast close by is felt: harder and longer the nearer it is, nothing past 45 m
    this.effects.onBoom = (at, k) => { if (this.campaign && this.campaign.lights) this.campaign.lights.blast(at, k); const d = at.distanceTo(this.player.pos); if (d < 45) { const f = 1 - d / 45; buzz([Math.round(40 + 160 * f * Math.min(1.5, k)), 40, Math.round(30 + 90 * f)], { gap: 0.15, kind: 'boom', pri: 2 }); } };
    this.audio = new Audio(); this.audio.game = this;
    this.loot = new Loot(this);
    this.hud = new HUD(this);
    await this.hud.map.build(pace);
    this.loot.spawnInitial();

    await pace.step('gear', 'Preparing your gear');
    this.player = new Player(this);
    this.recon = new Recon(this); this.air = new AirSupport(this);
    this.scope = new Scope(this);
    this.view = new ViewModel(this);
    this.view.preload(WEAPON_IDS, RARITY.length);
    this.view.studio(); head.ask(this.view.scene, this.view.scene); pace.early();
    await pace.step('patrols', 'Deploying enemy patrols');
    this.bots = []; // every enemy soldier
    this.campaign = new Campaign(this, this.save);
    for (const b of this.campaign.bases) if (b.boat) this.campaign.vehicles.push(new Boat(this, b.boat.x, b.boat.z, b.boat.yaw)); // (moored at the harbour's quay)
    await pace.at(0.8);
    this.mines = new SeaMines(this); // afloat off the harbour and round the coasts
    this.campaign.seas = new SeaPatrols(this, this.campaign); // the enemy's own boats, out beyond them
    this.k9 = new K9(this); // the dog (nor can he be seen or hit)
    this.wolf = new Wolf(this); // (this one can)
    this.supplies = new Supplies(this); // water, food and rest
    this.mate = new Mate(this); // the other operator (never among the actors: nobody can see or hit him)
    this.bandit = new Friendlies(this); // the men of the two friendly posts (nor are they)
    this.extract = new Extraction(this); this.raid = new Raid(this); this.allies = [...this.bandit.men, ...this.raid.men, this.extract.crew]; // and three more, who come when they are called
    this.actors = [this.player, ...this.bots];

    this.input = new Input(r.domElement);
    this.touch = TOUCH ? new TouchControls(this) : null;
    this.aimAssist = TOUCH ? new AimAssist(this) : null; this.padAssist = this.aimAssist || new AimAssist(this); this.pad = new Pad(this); // (with a controller the same help as on a phone; none for the mouse)
    this.beat = new Beat(); ahead = this.renderer;
    this.deep = new Underwater(this.scene, this.world); // what a diver sees
    this.wake = new Wake(this.scene, this.world); // the foam behind the boat
    this.stage = new Stage(this); // the start screen's picture, and the opening's (stage.js)

    // Fit the canvas to the window. Phones turning to landscape fire 'resize' before the new size is
    // known (or not at all, in some in-app browsers), which left the scene drawn at portrait size with
    // a black band beside it: so every frame also checks that the canvas still matches the window.
    // The canvas itself is stretched over the whole screen by CSS (style.css), and its size on the page
    // is what is read here, not innerWidth: Chrome on Android can go on reporting the portrait width
    // for innerWidth after the phone is turned, while the page itself is laid out in landscape.
    this.fit = () => {
      const c = r.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight;
      // Compared with what the camera and the canvas really are, never with a remembered size: a window that
      // changed while the island was loading would otherwise stay squeezed for good. The sharpness too, as it
      // changes with the screen (a window dragged to a TV, the browser's zoom) and is held to a sane number of
      // pixels on a very big one.
      const q = this.quality || {}, ratio = Math.min(devicePixelRatio || 1, q.ratio || 2, Math.sqrt((q.pixels || 4.2e6) / (w * h))) * (DIRECT ? detail.res : 1);
      if (Math.abs(r.getPixelRatio() - ratio) > 0.004) r.setPixelRatio(ratio);
      // on a PC the read-outs and menus grow with a big screen (a 4K TV) and shrink into a small window (--ui, style.css)
      const big = Math.min(w / 1920, h / 1080), low = Math.min(w / 1180, h / 640), own = TOUCH ? 1 : big > 1 ? Math.min(2.5, big) : low < 1 ? Math.max(0.6, low) : 1, size = TOUCH ? 1 : this.settings.uiSize || 1, ui = size > 1 ? Math.max(own, Math.min(own * size, low)) : Math.max(0.6, own * size); // (made bigger only as far as it all still fits)
      if (this._ui !== ui) { this._ui = ui; document.documentElement.style.setProperty('--ui', ui.toFixed(3)); }
      const s = r.getSize(this._fit || (this._fit = new THREE.Vector2()));
      if (s.x !== w || s.y !== h) r.setSize(w, h, false);
      if (Math.abs(this.camera.aspect - w / h) > 1e-4) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    };
    addEventListener('resize', this.fit);
    addEventListener('orientationchange', () => setTimeout(this.fit, 250));
    if (window.visualViewport) visualViewport.addEventListener('resize', this.fit);
    this.fogBase = new THREE.Color('#cfe7fa');
    this.perf = new Perf(() => this.applyDetail());
    this.setupUI();
    this.applySettings();
    pace.early(); await pace.step('scans', 'Final checks');
    await surf; this.world.paintFar(r);
    this.torches = new Torches(this); for (const m of torchMats(this.torches)) LIGHT_MATS.add(m);
    const isle = this.world.isle; { this.lean = new Lean(r); if (isle) { isle.lean = this.lean; const H = this.world.horizon; for (const B of [H.mesh, H.treeMesh]) for (const a of Object.values(B.geometry.attributes)) this.lean.keep(a); /* (its corners are never looked at again; its triangles are, when a building goes: horizon.js `piece`) */ } else for (const c of this.world.culled) c.obj.traverse((o) => { if (o.isMesh && o.geometry) this.lean.shape(o.geometry); }); }
    head.done(); await this.warmUp(pace); head.letGo();
    this.renderCareer();
    await treesAhead(this.physics, [...this.campaign.vehicles, ...this.campaign.traffic.list].map((v) => v.mesh && v.mesh.hull && v.mesh.hull.geometry).filter(Boolean));
    this.skyline = new Skyline(this); await this.skyline.measure();
    if (!isle) await this.foresee().catch((e) => console.error('foreseeing:', e)); // (never in the way of the game itself)
    this.stage.cut(this.stage.menuShot(TOD, WX)); if (isle) await isle.gather(r, [this.camera.position, this.stage.focus].filter(Boolean), REACH * this.viewScale);
    if (isle && isle.hashes.length && !import.meta.env.DEV) tidy(new Set([...hashes(), ...isle.hashes])).catch(() => {}); // (what the last version had and this one has not)
    if (isle) isle.prime([this.landing()]); // (where he will be put down: its files are had while he is in the menu)
    r.setAnimationLoop((t) => this.frame(t));
    window.__game = this; window.__TOD = TOD; window.__WX = WX; window.__W = WEAPONS_MOD;
    await pace.step('settle'); await this.settle();
    this.perf.reset(); this.applyDetail();
    await pace.done('Ready');
    window.__warm = Math.round(performance.now()); // (nothing is left to be made ready while the game runs)
    const el = document.getElementById('loading');
    document.getElementById('menu').classList.remove('hidden');
    el.classList.add('done');
    setTimeout(() => el.remove(), 1800);
  }

  // The first frames stutter while the graphics card catches up: wait for a run of quick ones, but not for long.
  settle() {
    return new Promise((go) => {
      const end = performance.now() + 4000;
      let last = performance.now(), smooth = 0;
      const tick = () => {
        const now = performance.now();
        smooth = now - last < 50 ? smooth + 1 : 0; last = now;
        if (smooth >= 8 || now > end) go(); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      setTimeout(go, 5000); // a hidden tab gets no frames
    });
  }

  lock() {
    // on a touch screen there is no pointer to lock: playing simply means not paused
    if (this.touch) { this.touch.releaseAll(); this.input.locked = true; this.syncPause(); this.touch.fullscreen(); return; }
    const c = this.renderer.domElement;
    if (document.pointerLockElement === c) return;
    if (PAD.on) { this.input.locked = this.input.free = true; this.syncPause(); if (XBOX && !document.fullscreenElement) try { document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch (e) { /* not allowed */ } return; } // (a controller needs no mouse: see pad.js)
    const plain = () => { try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } };
    if (this.settings.raw) {
      try {
        const p = c.requestPointerLock({ unadjustedMovement: true });
        if (p && p.catch) p.catch(plain); // raw input unsupported -> fall back
      } catch (e) { plain(); }
    } else plain();
  }

  applySettings() {
    const st = this.settings;
    this.player.sens = st.sens;
    this.player.adsSens = st.ads;
    for (const a of [this.aimAssist, this.padAssist]) if (a) a.on = !!st.aimAssist;
    setHaptics(st.haptics !== false);
    this.player.baseFov = st.fov;
    this.audio.setVolume(st.volume); this.audio.setAmbience(st.ambience ?? 0.5);
    const q = QUALITY[st.quality] || QUALITY.balanced;
    if (this.quality !== q) { const fresh = !!this.quality; if (fresh && this.warmer && !DIRECT && q.post !== this.quality.post) this.warmer.later(q.post).catch(() => {}); this.quality = q; this.perf.reset(fresh, q.begin || 0); this.applyDetail(); }
    this.sunShadow.want = q.shadow; this.post.most = q.draw || 1e9;
    { const r = document.documentElement, k = st.hud ?? 1; r.classList.toggle('faint', k < 0.995); r.style.setProperty('--hud', k); }
    document.getElementById('fps').style.display = st.fps ? 'block' : 'none';
    // the hour: sun, sky and haze
    this.cycle = st.tod === 'cycle';
    const wx = this.sky(), t = this.cycle ? todAt(this.clock()) : TOD[st.tod] || TOD.day;
    if (!(this.stage && this.stage.on) && (this.tod !== t || this.wx !== wx)) this.applyTod(t, wx); // (the start screen has its own light)
    for (const el of document.querySelectorAll('[data-set]')) {
      const k = el.dataset.set;
      if (el.type === 'checkbox') el.checked = !!st[k]; else el.value = st[k];
    }
    for (const el of document.querySelectorAll('[data-val]')) {
      const d = SETTINGS.find((x) => x.k === el.dataset.val);
      el.textContent = d.fmt(Number(st[d.k]));
    }
    keepSettings(st);
    const k = st.camo; wearCamo(k).then((now) => { if (now !== k && st.camo === k) { st.camo = now; this.hud.toast('That camouflage could not be fetched'); this.applySettings(); } });
  }

  // The weather now: the one chosen in the settings, or wherever the changing weather has got to (kept in the save).
  sky() {
    if (WX[this.settings.weather]) return WX[this.settings.weather];
    const s = this.save.wx || (this.save.wx = { is: 'clear', was: 'clear', t: TURN, left: spell('clear') }), k = Math.min(1, s.t / TURN);
    return wxBlend(WX[s.was], WX[s.is], k * k * (3 - 2 * k));
  }
  turnWeather(dt) {
    this.sky(); const s = this.save.wx; s.t += dt;
    if ((s.left -= dt) <= 0) { const n = wxNext(s); if (n !== s.is) { s.was = s.is; s.is = n; s.t = 0; } s.left = spell(s.is) + (n === s.was ? 0 : TURN); }
  }
  // The hour: sun, sky and haze (a preset, or one blended from two of them as the day goes by).
  applyTod(t, wx) {
    const night = !!(this.tod && this.tod.night);
    this.tod = t; this.todFog = new THREE.Color(t.fog); this.wx = wx; this.wxFog = new THREE.Color(wx.fog || '#fff');
    if (this.cycle) sunAt(this.clock(), this.sunDir); else this.sunDir.set(...t.dir).normalize(); this.sun.color.set(t.sun); this.sun.intensity = t.si * wx.sun;
    this.hemi.color.set(t.sky); (this.hemiCol || (this.hemiCol = new THREE.Color())).copy(this.hemi.color); this.hemi.groundColor.set(t.ground); this.hemi.intensity = this.hemiBase = t.hi * wx.hemi; this.world.skyUniforms.uCover.value = wx.cover;
    this.airSun = this.sun.color.clone(); this.airSky = this.hemi.color.clone(); this.airGround = this.hemi.groundColor.clone(); // (as they are above water: underwater.js tints them)
    const u = this.world.skyUniforms; u.sunDir.value.copy(this.sunDir); u.uMoon.value = 1 - smoothstep(0.3, 0.6, t.light ?? 1); // (it comes out as the light goes)
     u.uDisc.value = t.bare ? 0 : 1; // (bare: moonlight, but the moon itself out of the picture)
    u.top.value.set(t.top); u.mid.value.set(t.mid);
    { const k = 1.6 * (t.light ?? 1) ** 1.5 * (1 - smoothstep(0.05, 0.6, wx.cover || 0)), m = 1 - (t.light ?? 1); u.uGlint.value.setRGB(k * (1 - 0.3 * m), k * (0.9 - 0.08 * m), k * (0.7 + 0.3 * m)); } // no sun or moon on the water through a closed sky
    this.exposure = t.exp * (wx.exp || 1); this.setOptic(this.optic); this.sun.shadow.needsUpdate = true;
    this.windowsLit(); // lit windows after dark
    const light = (t.light ?? 1) * (wx.cover ? 1 - wx.cover * 0.3 : 1); u.uLight.value = light; this.weather.setLight(light); this.effects.light = light;
    if (!night && t.night && this.state === 'play' && this.hud) this.hud.toast(fingers() ? 'Night falls. Goggles button: tap for night vision, again for thermal' : 'Night falls. Press L for night vision, again for thermal', 6);
  }
  // rooms lit behind the windows: only after dark, and not to a thermal sight
  // After dark the rooms have their lights on (the enemy has no night vision): the inside of every building is lit
  // (rooms.js), so through a window you see the room itself, and a soft glow spills out round the frame. No longer
  // a flat glowing pane over the glass.
  windowsLit() {
    const on = !!(this.tod && this.tod.night) && this.optic !== 'thermal'; const M = this.world.mats;
    M.winWarm.visible = M.winCool.visible = false;
    for (const m of [M.winHaloWarm, M.winHaloCool]) { m.visible = on; m.opacity = 0.16; }
    const t = this.tod, th = this.optic === 'thermal'; roomU.uLampOn.value = on ? 1 : 0; roomU.uLampLow.value = th || !t ? 0 : lerp(1.9, 1.2, this.darkness); roomU.uDeep.value = 0.2 / Math.max(0.02, (this.hemiBase || 1) * (0.21 * this.hemi.color.r + 0.72 * this.hemi.color.g + 0.07 * this.hemi.color.b)); glassU.value = th || !t ? 1 : 0.15 + 0.85 * Math.min(1, t.light ?? 1);
    roomU.uDayIn.value.set(t ? t.sky : '#cfe0f0').lerp(_ca.set(t ? t.sun : '#fff1d6'), 0.62).multiplyScalar(th || !t ? 0 : 1.7 * (t.light ?? 1) * (this.wx ? 0.45 + 0.55 * this.wx.sun : 1)); // what comes in at the windows
  }
  // The campaign's clock, in hours: 20 minutes of play make a day. It begins at 1500: some four minutes of daylight, then night.
  clock() { return this.save.clock ?? (this.save.clock = 15); }
  // the hour as the player's watch shows it: the running clock, or the hour each fixed setting stands for
  hourNow() { return this.cycle ? this.clock() : ({ dawn: 6.25, day: 12, dusk: 19, night: 23 })[this.settings.tod] ?? 12; }
  showClock() {
    const el = this.clockEl || (this.clockEl = Object.assign(document.createElement('div'), { id: 'clock24' }));
    if (!el.parentNode) document.getElementById('hud').appendChild(el);
    const h = this.hourNow(), t = String(Math.floor(h)).padStart(2, '0') + String(Math.floor((h % 1) * 60)).padStart(2, '0');
    if (!el.firstChild) { el.innerHTML = '<span class="reflex"></span><svg class="sky" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg><span></span><span class="at"></span>'; }
    const wx = this.wx || {}, cold = this.world.biomeAt(this.player.pos.x, this.player.pos.z)[1] * this.world.ashore(this.player.pos.x, this.player.pos.z) > 0.5, is = wx.rain > 0.3 ? (cold ? 'snow' : 'rain') : wx.cover > 0.4 ? 'cloud' : this.tod && this.tod.night ? 'moon' : 'sun';
    const [eye, sky, time, at] = el.children, p = this.player.pos, here = gridOf(p.x, p.z); if (time.textContent !== t) time.textContent = t; if (at.textContent !== here) at.textContent = here; // (where he stands, to the metre: the same grid as on the drone's feed)
    if (el.dataset.wx !== is) { el.dataset.wx = is; sky.innerHTML = SKY[is]; }
    this.reflex.show(eye);
  }

  // Optics: bare eyes, night vision (modern white-phosphor tubes, a cool blue-white, as clear as the bare eye's view; only
  // worth it at night) and a white-hot thermal sight (bodies glow, the land a cool grey, the sky black).
  // Switched from the player (see player.js).
  setOptic(mode = 'off') {
    const fresh = mode !== this.optic; this.optic = mode; this.nvg = mode === 'nvg'; // (fresh: just switched on, and not only the hour or the weather that has moved on)
    const th = mode === 'thermal';
    // snow is ice cold: through the thermal sight a snowfield goes near black, so the men (drawn at a fixed
    // white-hot, see body.js) stand out against it; the snow weight where the player is sets how far
    if (fresh) { this.thSnow = this.snowHere(); this.darkNow = this.darkHere(); this.nvGain = this.nvWant(); } this.opticLight();
    this.post.look(mode); this.postT = 0;
    HEAT.value = th ? 1 : 0; if (this.effects) this.effects.casM.material.color.set(mode === 'nvg' ? '#2e2512' : '#c9a253'); // (brass this close, brightened as the far ground is, came out as white sticks)
    for (const m of LIGHT_MATS) m.visible = !th; this.windowsLit();
    if (this.world.skyUniforms) this.world.skyUniforms.uThermal.value = th ? 1 : 0;
    const el = document.getElementById('nvg'); el.classList.toggle('on', mode !== 'off'); el.classList.toggle('thermal', th);
  }
  snowHere() { const p = this.player && this.player.pos; return p ? this.world.biomeAt(p.x, p.z)[1] || 0 : 0; }
  // How dark the hour is: 0 in daylight, 1 at night. As the goggles' gain goes by it, their picture stays as bright as it is while the
  // light fades: a tenth of the light left, ten times the gain.
  get darkness() { return clamp(-Math.log10(Math.max(0.1, (this.tod && this.tod.light) ?? 1)), 0, 1); }
  darkHere() { return this.player && this.player.pos && this.world.below(this.player.pos) ? 0.73 : this.darkness; } // (down in the bunker the hour makes no difference)
  // Automatic gain: in the time it takes a real pair, and as much of it up as down, never at a stroke.
  autoGain(dt) {
    if (this.nvg) this.nvGain = Math.exp(damp(Math.log(this.nvGain), Math.log(this.nvWant()), 1.8, dt));
    else { this.darkNow = damp(this.darkNow ?? this.darkness, this.darkHere(), 1.8, dt); this.thSnow = damp(this.thSnow || 0, this.snowHere(), 1.8, dt); }
  }
  // The tubes turn themselves up where there is less to see by: under cloud, out over dark water, and most of all down in it.
  // By day they turn themselves right down: a little brighter than the bare eye sees, not a white sheet.
  nvWant() {
    const p = this.player, cover = (this.wx && this.wx.cover) || 0, at = p && p.pos, deep = at && p.under ? p.level - at.y : 0;
    if (at && this.tod && this.world.below(at)) return this.world.dim(at, this) ? 6 / (1 + 120 * this.world.rooms.spill(at) * (this.tod.light ?? 1)) : 0.2; // (down in the bunker it goes by the lamps, and by the day at its doors)
    const n = this.tod ? this.darkness : 0;
    const day = at && p.under ? lerp(0.24, 0.7, clamp(deep / 30, 0, 1)) : 0.2 + 0.06 * cover;
    const dark = !at ? 1 : p.under ? lerp(4, 13, Math.sqrt(clamp(deep / 14, 0, 1))) : (1.9 + 1.1 * cover) * lerp(1, 1.7, smoothstep(6, -10, this.world.coastAt(at.x, at.z)));
    return day * (dark / day) ** n;
  }
  // How bright the picture is drawn, and on top of that the gain he has dialled in himself: G- and G+, five steps either
  // way, kept apart for night vision and thermal. (A tap is a step; held, it runs on.)
  get gainKey() { return this.nvg ? 'gainNv' : 'gainTh'; }
  get gain() { return 1.27 ** (this.optic && this.optic !== 'off' && !(this.stage && this.stage.on) ? this.settings[this.gainKey] || 0 : 0); }
  opticLight() {
    const th = this.optic === 'thermal', n = this.darkNow ?? 0; RIME.value = th ? 1 : 0; COLD.value = th ? 1 - 0.28 / (1 - 0.72 * (this.thSnow || 0)) : 0;
    const k = (this.nvg ? 7 * this.nvGain : th ? (0.5 * 6.8 ** n) ** (1 - (this.thIn || 0)) * (2.4 * 6.25 ** n) ** (this.thIn || 0) * (1 - 0.72 * (this.thSnow || 0) * (1 - (this.thIn || 0))) : 1) * this.gain; AMP.value = SHARED ? k : 1; this.renderer.toneMappingExposure = (this.exposure || 1) * (SHARED ? 1 : k);
  }
  dialGain(dt) {
    const I = this.input, up = I.down('BracketRight'), dn = I.down('BracketLeft'), hit = (I.hit('BracketRight') ? 1 : 0) - (I.hit('BracketLeft') ? 1 : 0);
    if ((this.optic || 'off') === 'off') { this.gainT = 0; return; }
    let by = hit; if (hit) this.gainT = 0; else if (up !== dn && (this.gainT = (this.gainT || 0) + dt) > 0.4) { this.gainT -= 0.11; by = up ? 1 : -1; }
    if (!up && !dn) this.gainT = 0; if (!by) return;
    const k = this.gainKey, was = this.settings[k] || 0, now = clamp(was + by, -5, 5); if (now === was) return;
    this.settings[k] = now; keepSettings(this.settings); this.audio.click(); this.opticLight();
    if (!fingers()) this.hud.toast(`${this.nvg ? 'Night vision' : 'Thermal'} gain ${now > 0 ? '+' : ''}${now}`);
  }
  // What the frame-rate guard has settled on (perf.js); how much of the picture's size is drawn, it sets itself.
  applyDetail() {
    this.fit();
    this.world.setGrass(this.quality.grass && this.perf.cur.grass > 0);
    this.viewScale = this.quality.view * this.perf.cur.view;
  }

  // Draw everything once while the menu loads, so no shader compile or geometry upload
  // interrupts the match the first time something comes into view.
  async warmUp(pace) {
    const r = this.renderer;
    // the player's guns, the motorbike and grenades do not exist yet, so add stand-ins
    const piece = new THREE.Mesh(this.campaign.fragGeo, this.campaign.fragMat);
    piece.castShadow = true; this.scene.add(piece);
    for (const id of WEAPON_IDS) for (let k = 0; k < RARITY.length; k++) piece.add(new Gun(id, k, true).group, new Gun(id, k, true, true).group);
    for (const o of [DIVER_OUTFIT, MATE_DIVER, PILOT]) piece.add(new CharacterModel(o).root); // (the first dive must not stall, nor the first helicopter)
    if (!this.player.ship) this.player.ship = new DropShip(this); const ship = this.player.ship; ship.m.root.visible = true; // (the one that brings him to an airdrop: ship.js)
    piece.add(crateMesh(), jumpKit(), buildBoatMesh().root, buildBikeMesh().root, new THREE.Mesh(caseGeo(), this.campaign.caseMat));
    // and what only shows up later: canopy, missile and flare, weapon lights, glare and light pools
    const lamp = beam(); piece.add(makeCanopy(), missileMesh(), lamp, new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), ...SHINE, depthWrite: false, transparent: true })), new THREE.Sprite(glintMat()));
    piece.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glow(), ...SHINE, depthWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -4 })));
    const all = []; this.scene.traverse((o) => all.push(o)); sortKinds(all);
    this.camera.position.set(0, 80, 0);
    this.sun.shadow.needsUpdate = true;
    // the point light of a flashbang or of enemy gunfire at night: there from the start, as the number of lights is part of
    // every shader (torch.js)
    const C = this.campaign;
    if (!C.flashLight) { C.flashLight = new THREE.PointLight('#fff6e8', 0, 0.001, 1.6); this.scene.add(C.flashLight); }
    if (!C.lamps.built) { C.lamps.build(); C.lamps.group.visible = false; } if (C.sweep.list.length && !C.sweep.made) C.sweep.make(); // (else the first nightfall stalls)
    C.heat.prime(); // (what a thermal sight adds to the world)
    const vm = this.view;
    // Shaders first, all of them, then everything drawn once: whatever is not ready here stalls the game when it is wanted.
    // Only for the kind of picture that is played in; the other (goggles) follows while the menu is up. See warm.js.
    const post = !!this.quality.post && this.settings.post !== false, on = this.post.on; vm.studio(); vm.light('off');
    const W = (this.warmer = new Warmer(r, this.post, [{ scene: this.scene, camera: this.camera, draw: () => r.render(this.scene, this.camera) }, { scene: vm.scene, camera: vm.cam, draw: () => vm.render() }], this.world.isle));
    await W.now(post, pace);
    await pace.step('finish');
    W.in(post, () => vm.warm());
    vm.drawHolo(true);
    this.post.on = on;
    this.scene.remove(piece); dropBeam(lamp); if (!ship.on) ship.end();
  }

  // What the first line of the menu offers: a new campaign, or the one in progress and where it stands.
  renderCareer() {
    const c = this.save, C = this.campaign, b = C.current(), begun = c.time > 5, btn = document.getElementById('playBtn');
    btn.firstElementChild.textContent = begun ? 'Continue' : 'Begin';
    btn.lastElementChild.textContent = !begun ? '' : b ? b.name : C.open() ? 'Choose a mission' : 'All sites cleared';
    document.getElementById('newBtn').classList.toggle('hidden', !begun);
  }
  // The start screen: a list down the side, and a panel that slides in for settings, controls or starting over.
  setupMenu() {
    const menu = document.getElementById('menu'), items = [...menu.querySelectorAll('nav button')], show = (id) => { for (const p of menu.querySelectorAll('.panel')) p.classList.toggle('open', p.id === 'panel-' + id); };
    const mark = (b) => items.forEach((x) => x.classList.toggle('on', x === b));
    for (const b of items) {
      b.addEventListener('pointerenter', () => mark(b)); b.addEventListener('focus', () => mark(b));
      if (b.dataset.panel) b.addEventListener('click', () => { const open = document.getElementById('panel-' + b.dataset.panel).classList.contains('open'); mark(b); show(open ? '' : b.dataset.panel); });
    }
    for (const b of [...menu.querySelectorAll('[data-close]'), menu.querySelector('.shade')]) b.addEventListener('click', () => show(''));
    document.getElementById('playBtn').addEventListener('click', () => this.start());
    document.getElementById('eraseBtn').addEventListener('click', () => { clearSave(); location.reload(); });
    addEventListener('keydown', (e) => {
      if (this.state !== 'menu' || this.leaving || menu.classList.contains('hidden')) return;
      const list = items.filter((b) => !b.classList.contains('hidden')), i = list.findIndex((b) => b.classList.contains('on'));
      if (e.code === 'Escape') show('');
      else if (e.target.closest && e.target.closest('.panel')) return;
      else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); list[(i + (e.code === 'ArrowDown' ? 1 : list.length - 1)) % list.length].focus(); }
      else if (e.code === 'Enter' && document.activeElement === document.body && i >= 0) list[i].click();
    });
    // sound may only start with a touch or a key: the first one brings up the wind and the birds
    for (const t of ['pointerup', 'keydown']) addEventListener(t, () => { if (this.state === 'menu') this.audio.init(); }, { once: true });
    this.opening = new Opening(this, (name) => { this.stage.cut(this.stage.openingShot(name, TOD, WX)); this.postT = 0; }, (name) => { const I = this.world.isle; if (I) I.prime(name ? this.stage.place(name, TOD, WX) : [this.landing()]); });
  }

  // A controller picked up, or put down again for the keyboard: everything that names a key names the other now.
  onPad() {
    const root = document.documentElement.classList; root.toggle('pad', PAD.on); this.aimAssist = PAD.on || TOUCH ? this.padAssist : null; if (this.touch) this.touch.update(); // (its buttons go, or come back, before anything else is pressed)
    for (const el of document.querySelectorAll('[data-controls]')) el.innerHTML = controlsHTML(); setupManual(document.getElementById('manual'), document.querySelector('#pause .pz-main'));
    document.querySelector('#resumeBtn kbd').innerHTML = PAD.on ? glyphs('{MENU}') : 'Esc'; if (this.tutorial) this.tutorial.words(); if (this.hud) { this.hud.promptRaw = undefined; this.hud.map.hint(); }
  }

  setupUI() {
    for (const el of document.querySelectorAll('[data-settings]')) el.innerHTML = settingsHTML();
    for (const el of document.querySelectorAll('[data-controls]')) el.innerHTML = controlsHTML();
    const main = document.querySelector('#pause .pz-main'); setupManual(document.getElementById('manual'), main);
    // pause menu tabs
    for (const b of document.querySelectorAll('#pause .pz-tab')) b.addEventListener('click', () => {
      for (const x of document.querySelectorAll('#pause .pz-tab')) x.classList.toggle('on', x === b);
      for (const p of document.querySelectorAll('#pause .pz-pane')) p.classList.toggle('hidden', p.dataset.pane !== b.dataset.tab);
      main.scrollTop = 0;
    });
    this.setupMenu();
    this.tutorial = new Tutorial(this); document.getElementById('teachBtn').addEventListener('click', () => { this.lock(); this.tutorial.start(); });
    for (const el of document.querySelectorAll('[data-set]')) {
      const ev = el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        const k = el.dataset.set;
        this.settings[k] = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : parseFloat(el.value);
        this.applySettings();
        if (k === 'haptics') buzz([220, 90, 220], { pri: 4 }); // (switched on: felt at once, or not)
      });
    }
    document.getElementById('resumeBtn').addEventListener('click', () => this.lock());
    // an assault boat of your own, on the nearest water with room for it
    this.spawnBoat = () => {
      const C = this.campaign, pl = this.player, W = this.world, P = this.physics; if (pl.riding) return;
      for (let r = 3.2; r < 60; r += r < 12 ? 1.6 : 4) for (let i = 0; i < 16; i++) {
        const a = pl.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8), x = pl.pos.x - Math.sin(a) * r, z = pl.pos.z - Math.cos(a) * r; if (Math.abs(W.waterLevel(x, z) - pl.pos.y) > 18) continue;
        for (const yaw of [a, a + Math.PI / 2, a + Math.PI / 4]) { // (pointing away from him if it can, so that it is ready to go)
          const fx = -Math.sin(yaw), fz = -Math.cos(yaw); if (!floats(W, x, z, yaw) || !this.mines.clear(x, z, 7) || [-1.4, 0, 1.4].some((k) => P.blockedAt(x + fx * k, z + fz * k, W.waterLevel(x, z) - 0.15, 1.2)) || C.vehicles.some((v) => v !== this.ownBoat && Math.hypot(v.pos.x - x, v.pos.z - z) < 5)) continue;
          const old = this.ownBoat; if (old) { old.dispose(); const k = C.vehicles.indexOf(old); if (k >= 0) C.vehicles.splice(k, 1); }
          C.vehicles.push((this.ownBoat = new Boat(this, x, z, yaw))); this.audio.splash(this.ownBoat.pos, 0.6);
          this.hud.toast(r < 5 ? (fingers() ? 'Boat ready: tap USE to get in' : 'Boat ready: press E to get in') : `Boat ready, ${Math.round(r)} m away on the water`, 3); return;
        }
      }
      this.hud.toast('No water near enough for a boat');
    };
    // an armoured 4x4 of your own, a few steps off on clear ground (P)
    this.spawnCar = () => {
      const C = this.campaign, pl = this.player, W = this.world, P = this.physics; if (pl.riding) pl.dismount();
      for (let ring = 0; ring < 4; ring++) for (let i = 0; i < 12; i++) {
        const a = pl.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6), r = 5.5 + ring * 3.5, x = pl.pos.x - Math.sin(a) * r, z = pl.pos.z - Math.cos(a) * r, y = W.heightAt(x, z);
        if (W.inWater(x, z, y + 0.4) || Math.abs(y - pl.pos.y) > 5) continue; if (W.unevenAt(x, z) > 1.2) continue; const yaw = a + Math.PI / 2, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        if ([-2.4, -1.2, 0, 1.2, 2.4].some((k) => Math.abs(W.heightAt(x + fx * k, z + fz * k) - y) > 1.1 || P.blockedAt(x + fx * k, z + fz * k, W.heightAt(x + fx * k, z + fz * k), 1.35))) continue;
        const old = this.ownCar; if (old && old.rider === null) { old.unpark(); old.mesh.root.removeFromParent(); const k = C.vehicles.indexOf(old); if (k >= 0) C.vehicles.splice(k, 1); }
        const car = (this.ownCar = new Car(this, new THREE.Vector3(x, y, z), yaw, W.biomeId(x, z) === 'desert' ? 'tan' : 'olive')); car.park(); C.vehicles.push(car);
        this.hud.toast(fingers() ? '4x4 ready: walk up to it and tap USE to drive' : '4x4 ready: walk up to it and press E to drive', 3); return;
      }
      this.hud.toast('No clear ground for a 4x4 here');
    };
    this.spawnHeli = () => {
      const C = this.campaign, pl = this.player, W = this.world, P = this.physics;
      if (pl.chute === 'rope') return; if (pl.riding) pl.dismount();
      // try ahead first, then round the player, on level dry ground with nothing in the way
      let spot = null;
      for (let ring = 0; ring < 5 && !spot; ring++) for (let i = 0; i < 12 && !spot; i++) {
        const a = pl.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6), r = 14 + ring * 6;
        const x = pl.pos.x - Math.sin(a) * r, z = pl.pos.z - Math.cos(a) * r, y = W.heightAt(x, z);
        if (W.inWater(x, z, y + 0.5)) continue;
        let ok = true;
        for (const [ox, oz] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5], [3.6, 3.6], [-3.6, 3.6], [3.6, -3.6], [-3.6, -3.6]]) {
          const gy = P.groundAt(x + ox, z + oz, y + 6, 0.3);
          if (Math.abs(gy - y) > 1.2 || [0, 1.5, 2.5].some((h) => P.blockedAt(x + ox, z + oz, gy + h, 2.6))) { ok = false; break; }
        }
        if (ok) spot = { x, z, a };
      }
      if (!spot) { this.hud.toast('No clear ground for a helicopter here'); return; }
      // the last one spawned goes, unless someone is in it
      if (this.ownHeli && !this.ownHeli.rider && !this.ownHeli.dead) { const o = this.ownHeli; o.dispose(); C.helis = C.helis.filter((h) => h !== o); C.vehicles = C.vehicles.filter((v) => v !== o); }
      const pos = new THREE.Vector3(spot.x, P.groundAt(spot.x, spot.z, W.heightAt(spot.x, spot.z) + 6, 0.5), spot.z);
      const task = { kind: 'heli', done: true, dev: true, pos, yaw: spot.a + Math.PI / 2, mesh: new THREE.Group(), solids: [] }; // done already: not an objective
      const h = new Helicopter(this, task); h.park();
      C.helis.push(h); C.vehicles.push(h); this.ownHeli = h;
      this.hud.toast(fingers() ? 'Helicopter ready: walk up and tap USE to fly' : 'Helicopter ready: walk up and press E to fly', 3);
    };
    // ---- dev: invincible; and invisible, to look round in peace ----
    const devPane = document.getElementById('devPane');
    this.renderDev = () => { const god = this.player.god, cloak = this.player.cloak; devPane.innerHTML = `<div class="sgroup dev-g"><button class="pz-btn dev-god${god ? ' on' : ''}" id="devGod"><span>Invincible: nothing can kill you</span><small>${god ? 'ON' : 'OFF'}</small></button><button class="pz-btn dev-god${cloak ? ' on' : ''}" id="devCloak"><span>Invisible: enemies never see or hear you</span><small>${cloak ? 'ON' : 'OFF'}</small></button><button class="pz-btn" id="devWolf"><span>Test wolf: bring him in now</span><small>CALL</small></button></div>`; };
    devPane.addEventListener('click', (e) => {
      const pl = this.player; if (e.target.closest('#devCloak')) { pl.cloak = !pl.cloak; if (pl.cloak) this.campaign.standDown(); this.renderDev(); return; }
      if (e.target.closest('#devWolf')) { const said = this.wolf.summon(); this.lock(); this.hud.toast(said, 3.5); return; }
      if (!e.target.closest('#devGod')) return;
      pl.god = !pl.god; if (pl.god) { pl.health = 100; pl.shield = 100; pl.wounds = 0; pl.legT = 0; } this.renderDev();
    });
    document.querySelector('#pause .pz-tab[data-tab="dev"]').addEventListener('click', () => this.renderDev());
    document.getElementById('quitBtn').addEventListener('click', () => { this.campaign.store(); location.reload(); });
    this.renderer.domElement.addEventListener('click', () => { if (this.state === 'play' && (!this.input.locked || this.input.free)) this.lock(); });
    const syncPause = () => {
      if (!this.input.locked && this.player) this.player.fragAim = this.player.coinAim = false; // (a grenade held ready goes back: letting go of it to press pause is not throwing it)
      const paused = this.state === 'play' && !this.input.locked ;
      document.getElementById('pause').classList.toggle('hidden', !paused); if (paused) { const fit = camoFor(this); for (const o of document.querySelectorAll('#pause [data-set=camo] option')) o.textContent = CAMOS.find(([k]) => k === o.value)[1] + (o.value === fit ? ' · fits here' : ''); }
      if (paused) {
        const c = this.campaign, sv = this.save, h = sv.clock ?? 0;
        const clock = this.settings.tod === 'cycle' ? `<div><b>${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}</b><span>Local time</span></div>` : '';
        document.getElementById('pzOp').innerHTML = `<div><b>${c.save.kills || 0}</b><span>Kills</span></div><div><b>${c.save.prisoners || 0}</b><span>Prisoners</span></div>${clock}`;
      }
    };
    this.syncPause = syncPause;
    document.addEventListener('pointerlockchange', syncPause);
    document.addEventListener('pointerlockerror', syncPause);
    document.getElementById('endscreen').addEventListener('click', (e) => {
      if (e.target.id === 'againBtn') this.redeploy();
    });
  }

  start() {
    if (this.leaving) return; this.leaving = true;
    this.audio.init();
    if (this.touch) this.touch.fullscreen();
    // a campaign with nothing done yet is told how it came to this first, once
    // (a device that gave up in the middle of it last time goes straight in: he has waited long enough)
    if (!this.save.told && !this.save.cleared.length && !/^(intro|start)/.test(LEFT || '')) this.opening.play(() => { this.save.told = true; this.enter(); });
    else this.enter();
  }
  // Out of the menu and onto the island, through black.
  enter() {
    this.lock(); this.fadeBlack(true, 0.45);
    setTimeout(() => {
      document.getElementById('menu').classList.add('hidden');
      this.stage.end(); this.state = 'play'; this.applySettings(); this.postT = 0;
      document.getElementById('hud').classList.remove('hidden');
      this.campaign.insert(); this.syncPause(); if (this.save.finale) this.finishCampaign();
      this.arrive().then(() => {
        this.updateAtmosphere(0); this.fadeBlack(false, 1.4);
        if (this.campaign.teaches()) setTimeout(() => this.tutorial.start(() => this.campaign.brief()), 1700);
      });
    }, 520);
  }

  // Behind the loading screen: the place he will be put down in, looked at all round, so that what stands there is on the graphics chip already and
  // the simpler shapes of it are being made while he is in the menu.
  landing() { const C = this.campaign, b = C.current() || C.lastDone() || C.bases[0]; return C.staging(b) || C.fallback(b); }
  async foresee() {
    const at = this.landing(), c = this.camera, was = [c.position.clone(), c.quaternion.clone(), c.fov];
    c.fov = this.settings.fov; c.updateProjectionMatrix(); this.world.cullTick = 0; const LOOKS = 8;
    for (let round = 0; round < 2; round++) for (let i = 0; i < LOOKS; i++) {
      c.position.set(at.x, this.world.floorAt(at.x, at.z) + 2, at.z); c.rotation.set(-0.05, i / LOOKS * Math.PI * 2, 0, 'YXZ'); c.updateMatrixWorld();
      this.updateAtmosphere(0); this.world.update(1 / 60, c.position, this.scene.fog.far, c, REACH * this.viewScale); this.shadows(c.position); this.sun.shadow.needsUpdate = true;
      this.warmer.in(!!this.quality.post && this.settings.post !== false, () => this.renderer.render(this.scene, c)); await new Promise((go) => setTimeout(go, 16));
    }
    c.position.copy(was[0]); c.quaternion.copy(was[1]); c.fov = was[2]; c.updateProjectionMatrix(); this.world.cullTick = 0;
  }
  // The first moments in a new place are the hard ones: all that stands there is handed to the graphics chip as it is first drawn, and what was
  // only roughed out is finished. All that is done behind the black: he looks once all round, and it lifts when the frames come evenly.
  async arrive() {
    noteAt('going in');
    const p = this.player, yaw = p.yaw, frame = () => new Promise((go) => { const late = setTimeout(go, 250); requestAnimationFrame(() => { clearTimeout(late); go(); }); }), LOOKS = 10; let t0 = performance.now(), last = t0, even = 0;
    this.beat.steady(); if (this.world.isle) { this.world.isle.clear([p.pos], REACH * this.viewScale + 25); await this.world.isle.gather(this.renderer, [p.pos], REACH * this.viewScale, 10000); this.campaign.lamps.ready(p.pos); last = t0 = performance.now(); }
    for (let i = 0; performance.now() - t0 < 2500 && even < 8; i++) {
      p.yaw = i < LOOKS ? yaw + (i + 1) / LOOKS * Math.PI * 2 : yaw; await frame(); const now = performance.now(), dt = now - last; last = now; this.perf.clear(30);
      even = i > LOOKS + 4 && dt < 24 && lodLeft() < 12 ? even + 1 : 0;
    }
    noteAt('playing'); p.yaw = yaw; this.arrivedIn = performance.now() - t0; this.perf.clear(60); this.beat.steady();
  }

  onKill(killer, victim) {
    const p = this.player;
    if (victim !== p) {
      this.loot.dropFrom(victim, victim.dropItems(), victim.prisoner ? { x: Math.cos(victim.yaw), z: -Math.sin(victim.yaw) } : null); // (a prisoner's go beside him, where his rifle is: not under him)
      if (killer === p && !victim.prisoner) p.kills++;
      this.campaign.onKill(killer, victim);
      return;
    }
    this.mined = p.deathCause === 'blast' && this.time - (this.minedAt ?? -9) < 0.5 ? (this.minedBoat ? 'boat' : 'near') : ''; this.diedIn = this.world.waterName(p.pos, this.physics); // (for the page that follows)
    this.shotFrom = killer && killer !== p ? { m: Math.round(killer.pos.distanceTo(p.pos)), way: bearing(killer.pos, p.pos) } : null; // (where it came from, for the page that follows)
    if (p.riding) p.dismount();
    if (this.recon.drone.phase !== 'off') this.recon.lose(); if (this.hud.mapOpen) this.hud.toggleMap(); // (on his feet again he has his own eyes, and his hands free)
    this.later(2.2, () => { if (!p.alive) this.killedInAction(killer); });
  }
  // something that comes a little later in the game's own time: while it is paused, that waits too
  later(sec, fn) { this.coming.push({ t: this.time + sec, fn }); }

  overlay(cls, html) {
    this.state = 'over';
    document.exitPointerLock();
    if (this.touch || this.input.free) this.input.locked = this.input.free = false;
    const el = document.getElementById('endscreen');
    el.className = cls; el.innerHTML = html;
  }
  killedInAction(killer) {
    this.audio.defeat();
    const p = this.player, how = p.deathCause, h = this.hourNow(), at = this.campaign.bases.map((b) => [Math.hypot(b.poi.x - p.pos.x, b.poi.z - p.pos.z) - b.poi.half, b.name]).sort((a, b) => a[0] - b[0])[0];
    const d = this.shotFrom, named = killer && killer.role === 'boss', who = killer && killer !== p ? (named ? killer.name : killer.name.toLowerCase()) : '', by = !who ? '' : named ? who : `${/^[aeiou]/.test(who) ? 'an' : 'a'} ${who}`;
    const line = how === 'bleed' ? 'Bled out before a dressing went on.' : how === 'shark' ? 'Taken by a shark.' : how === 'wolf' ? 'Brought down by a wolf.' : how === 'crash' ? 'Went down with the helicopter.' : this.mined ? (this.mined === 'boat' ? 'Your boat hit a sea mine.' : 'Caught by a sea mine.') : how === 'blast' ? `Caught in a blast${by ? ` set off by ${by}` : ''}.` : by ? `Shot by ${by}${d && d.m > 4 ? `, ${d.m} metres to the ${d.way}` : ' at arm\u2019s length'}.` : how === 'fall' ? 'Broken by the fall.' : 'Hit by your own fire.';
    const fact = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
    this.overlay('lose', `
      <div class="shade"></div>
      <div class="down"><h1>MAN DOWN</h1><p>${line}</p></div>
      <dl>${fact('Where', this.diedIn ? this.diedIn : at && at[0] < 160 ? at[1] : this.world.biomeLabel(p.pos.x, p.pos.z))}${fact('Time', String(Math.floor(h)).padStart(2, '0') + String(Math.floor((h % 1) * 60)).padStart(2, '0'))}${fact('Kills', p.kills)}</dl>
      <div class="up"><button id="againBtn">Get back up</button><p>Reaper Two drags you clear and patches you up. You keep your gear and progress. The men you dropped stay down, but the rest are on alert.</p></div>`);
    document.documentElement.classList.add('fallen');
  }
  // The campaign won: a few seconds of the field, then a slow fade to black, and only then the victory page
  // (over black, not the running game). KEEP PLAYING fades the world back in.
  fadeBlack(on, secs) {
    let el = document.getElementById('fadeBlack');
    if (!el) { el = Object.assign(document.createElement('div'), { id: 'fadeBlack' }); document.body.appendChild(el); }
    el.style.transition = `opacity ${secs}s ease-in-out`; void el.offsetWidth; el.style.opacity = on ? '1' : '0';
  }
  finishCampaign() {
    this.save.finale = 1; this.campaign.store(); // (owed until it has been seen: he may die of the last blast, or close the game)
    const n = this.endN = (this.endN || 0) + 1; // (begun again when he gets back up: only the last one counts)
    this.later(2.5, () => { if (n === this.endN && this.player.alive) this.fadeBlack(true, 2.8); });
    this.later(5.6, () => {
      if (n !== this.endN) return;
      if (!this.player.alive || this.state !== 'play') { this.fadeBlack(false, 1); return; }
      this.audio.victory(); this.player.spared = true; // (the war goes on behind the page: he is not to be shot while he reads it)
      const c = this.save; delete c.finale; this.campaign.store();
      this.overlay('win', `
        <div class="title">${FINALE.title.toUpperCase()}</div>
        <div class="sub">Operation NOX: fifty-six shells and two submarines destroyed</div>
        <div class="story">${FINALE.body.map((t) => `<p>${t}</p>`).join('')}<p class="sign">${FINALE.sign}</p></div>
        <div class="stats"><div><b>${c.kills}</b><span>Kills</span></div><div><b>${c.prisoners || 0}</b><span>Prisoners</span></div><div><b>${c.deaths}</b><span>Deaths</span></div><div><b>${Math.floor(c.time / 60)} min</b><span>In the field</span></div></div>
        <div class="btns"><button id="againBtn">Keep playing</button></div>`);
    });
  }
  redeploy() {
    document.documentElement.classList.remove('fallen');
    document.getElementById('endscreen').className = 'hidden';
    this.state = 'play'; this.player.spared = false; if (!this.player.alive) this.player.dazeT = this.player.suppr = 0; // (the blast that killed him does not blur the next man's eyes)
    this.lock();
    if (!this.player.alive) { clearRounds(); this.rockets.clear(); this.campaign.redeploy(); if (this.save.finale) this.finishCampaign(); }
    const isle = this.world.isle; if (isle && !isle.near(this.player.pos, 120)) { this.fadeBlack(true, 0); isle.gather(this.renderer, [this.player.pos], 160, 8000).then(() => { this.campaign.lamps.ready(this.player.pos); this.fadeBlack(false, 1.6); }); } else { this.campaign.lamps.ready(this.player.pos); this.fadeBlack(false, 1.6); } // (what stands there is fetched behind the black)
  }

  // the finishing pass: on the High and Balanced presets, through goggles as well
  postOn() {
    const on = !!(DIRECT || (this.quality && this.quality.post)) && (SHARED || (this.optic || 'off') === 'off') && this.settings.post !== false;
    this.post.on = on;
    if (on && ((this.postT = (this.postT || 0) - 1) <= 0)) { this.postT = 30; const p = this.player && this.player.pos; this.post.grade({ hour: this.stage.on ? this.stage.hour : this.hourNow(), dark: this.tod ? 1 - smoothstep(0.3, 0.6, this.tod.light ?? 1) : 0 }, p ? this.world.biomeAt(p.x, p.z)[1] || 0 : 0, this.stage.on ? this.stage.look : null); }
  }
  frame(t) {
    const idle = this.state === 'play' && !this.input.locked, was = this.beat.last;
    if (!this.beat.tick(t, idle ? 2 : 1)) return; // (a fast screen asks more often than there is a frame to make)
    const t0 = performance.now(); this.draw(was ? (t - was) / 1000 : 1 / 60, idle); this.busy = performance.now() - t0; this.busyN = (this.busyN || this.busy) + (this.busy - (this.busyN || this.busy)) * 0.05;
  }
  draw(rawDt, idle) {
    const dt = Math.min(0.05, rawDt);
    if (this.frameN % 15 === 0 || !this.frameN) this.fit(); // (reading the page's layout is not free)
    if (this.settings.fps) {
      this.fpsAcc = (this.fpsAcc || 0) + rawDt; this.fpsN = (this.fpsN || 0) + 1;
      if (this.fpsAcc > 0.5) { document.getElementById('fps').textContent = Math.round(this.fpsN / this.fpsAcc) + ' FPS · ' + Math.round(this.post.full * detail.res * 100) + '% · ' + (this.busyN || 0).toFixed(1) + ' ms'; /* (how sharp: of each side of the screen, how much is drawn; and how long the game's own work takes) */ this.fpsAcc = 0; this.fpsN = 0; }
    }
    { // looking down the sights costs more than not, and through a magnifier more again: allowed for before it begins
      const pl = this.player, held = pl.adsT > 0.05 && pl.held(), def = held && held.kind === 'weapon' ? WEAPONS_MOD.WEAPONS[held.id] : null;
      this.perf.aim(!def ? 0 : def.pip || (def.mag3 && (pl.magOn || pl.flip)) ? 2 : 1);
    }
    if (this.state === 'play' && !idle && !this.film.away) this.perf.frame(rawDt, Math.max(this.beat.due, 1000 / 60), this.busy || 0), this.beat.judge(rawDt, this.busyN || 0); else this.perf.clear(20);
    if (this.world.isle) { this.world.isle.still = this.stage.on; this.world.isle.pump(this.renderer); }
    this.frameN = (this.frameN || 0) + 1; if (this.warmer && !(this.state === 'menu' && !this.stage.on)) this.warmer.take();
    if ((this.shadeT = (this.shadeT || 0) + rawDt) > this.perf.cur.shadow / 60 - 0.004) { this.shadeT = 0; this.sun.shadow.needsUpdate = true; } // (by the clock: a fast screen gains nothing from more)
    const input = this.input;
    if (this.touch) this.touch.update(); if (this.pad) this.pad.update(rawDt > 0.25 ? 0.25 : rawDt);
    if (this.state === 'menu') {
      if (!this.stage.on) return;
      if (this.skyline) this.skyline.open(); // (seen from the air: nothing is left out)
      this.stage.update(dt);
      this.updateAtmosphere(dt, this.stage.high);
      this.world.update(dt, this.camera.position, this.scene.fog.far, this.camera, REACH * this.viewScale);
      this.shadows(this.stage.focus);
      this.postOn(); this.post.begin(); this.renderer.render(this.scene, this.camera); this.post.end(this.stage.t);
      input.endFrame();
      return;
    }
    const paused = this.state === 'play' && !input.locked;
    this.audio.setPaused(paused);
    this.tutorial.update(dt);
    if (!paused) this.step(dt); else this.player.coinAim = this.player.fragAim = false;
    const crawl = dt * this.reflex.k;
    this.updateAtmosphere(crawl, smoothstep(12, 90, this.camera.position.y - Math.max(0, this.world.heightAt(this.camera.position.x, this.camera.position.z)))); // (the haze lies low: from a helicopter or a parachute one sees over it)
    this.world.update(crawl, this.camera.position, this.seeFar, this.camera, REACH * this.viewNow, this.glass()); // (what stands ashore stays ready for when a diver comes up)
    this.clearance();
    this.shadows(this.film.focus);
    const scoped = this.scope.active;
    if (scoped) this.scope.sync();
    if (!paused) this.view.update(dt, input);
    if (this.state !== 'menu') this.hud.update(dt);
    // down the sights our body is out of view, but it still casts its shadow
    const root = this.player.model.root, unseen = this.player.fp && !root.visible;
    if (unseen) { root.visible = true; this.camera.layers.disable(OWN); }
    this.unseen(); this.torches.glows.gather(this.scene); this.hide(true); this.skyline.look(this.camera.position, dt);
    const ring = !scoped && this.view.holoSharp();
    this.postOn(); const lens = !scoped && this.view.active && this.view.pip(), SM = this.renderer.shadowMap;
    this.post.rush(this.film.rush, this.film.keepX, this.film.keepY, this.film.keepR); this.post.begin();
    if (scoped) this.scope.render();
    else { SM.autoUpdate = this.scene.matrixWorldAutoUpdate = !lens; this.view.behind.visible = lens; this.renderer.render(this.scene, this.camera); SM.autoUpdate = this.scene.matrixWorldAutoUpdate = true; this.view.behind.visible = false; /* (through the magnifier everything has just been put in its place, for the picture in the lens) */ if (this.view.active && this.view.gun) this.view.render(); }
    this.post.end(this.time || 0); if (ring) this.view.drawHolo(); this.skyline.back(); this.hide(false);
    if (unseen) { root.visible = false; this.camera.layers.enable(OWN); }
    input.endFrame();
  }

  // The men out beyond 52 m (nearer, their shadows show) and well outside the picture, or well hidden behind something: they go on living, but nothing of them
  // is posed, placed or looked through for drawing. hide(true) before a frame is drawn, hide(false) after.
  unseen() {
    const c = this.camera, F = this._uf || (this._uf = new THREE.Frustum()), S = this._us || (this._us = new THREE.Sphere(new THREE.Vector3(), 8)); c.updateMatrixWorld(); F.setFromProjectionMatrix((this._um || (this._um = new THREE.Matrix4())).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    const cast = (b, dim) => { b.dim = b.model.dim = dim; const skin = b.model.skin; b.model.root.traverse((o) => { if (o !== skin && (dim ? o.castShadow : o.userData.dimmed)) { o.castShadow = !dim; o.userData.dimmed = dim; } }); if (skin) skin.castShadow = !dim && b.model.detailOn !== false; };
    const look = (b) => { const d = b.pos.distanceToSquared(c.position), dim = this.world.dimAt(b.pos); if (dim !== !!b.dim) cast(b, dim); S.center.copy(b.pos); S.center.y += 1; b.out = !F.intersectsSphere(S); b.unseen = b.alive && b.model.root.visible && d > 52 * 52 && (b.out || b.behind > 0.3) || b.alive && !(b.pos.x < 0 ? this.world.labSeen : this.world.deepSeen) && this.world.below(b.pos) || this.world.hid(b.pos); return d; }; // (behind: for how long hidden by a hill or a wall, with room to spare: skyline.js)
    for (const m of this.allies) if (m.on) look(m); // (the friendly ones as well)
    for (const b of this.bots) {
      if (b.alive) b.diedAt = 0; else if (!b.diedAt) b.diedAt = this.time || 0.01;
      if (!b.model.root.visible) { b.unseen = false; continue; } // (asleep, or gone)
      chill(b.model.skin, b.alive || b.prisoner ? 0 : Math.min(1, (this.time - b.diedAt) / 10)); // (through a thermal sight: ten seconds from white to black)
      const d = look(b);
      if (b.unseen && b.lamp && b.lamp.visible && d < 100 * 100) b.lamp.updateWorldMatrix(true, false); // (his torch still lights the ground)
    }
  }
  hide(on) { const L = this._hid || (this._hid = []); if (on) { L.length = 0; for (const l of [this.bots, this.allies]) for (const b of l) if (b.unseen && b.model.root.visible) { b.model.root.visible = false; L.push(b.model.root); } } else { for (const r of L) r.visible = true; L.length = 0; } }

  // Point the sun's shadow at a place (sunshadow.js), and the player's own at the player.
  shadows(focus) {
    const dir = this.sunDir, own = this.ownSun, pl = this.player;
    if (this.world.sunless) this.sun.shadow.needsUpdate = false; else this.sunShadow.aim(focus, dir, this.real || 0, this.film.away ? pl.pos : null); // (nor is any shadow worked out that nobody can see)
    own.target.position.copy(pl.pos); own.position.copy(pl.pos).addScaledVector(dir, 30);
    const mine = (o) => o.layers.set(OWN), craft = (o) => o.layers.set(CRAFT), back = (o) => o.layers.set(0), ride = pl.riding && pl.ride ? pl.ride.mesh.root : null;
    pl.model.root.traverse(mine);
    if (this.ownRide && this.ownRide !== ride) this.ownRide.traverse(back);
    if (ride) ride.traverse(craft);
    this.ownRide = ride;
    // and whoever rides along: the other map is only redrawn every few frames, and on something fast his shadow fell behind him and caught up again
    const m = this.mate && this.mate.model.root, along = ride && this.mate.seat === pl.ride ? m : null, swap = (o, a, b) => o.traverse((q) => { if (q.layers.mask === 1 << a) q.layers.set(b); });
    if (along) swap(along, 0, CRAFT); else if (this.ownMate) swap(this.ownMate, CRAFT, 0);
    this.ownMate = along;
  }

  // What he looks through, if it magnifies: how many times, and how wide its picture is (horizon.js)
  glass() {
    const c = this.camera, half = (f) => Math.tan(f * Math.PI / 360), G = this._gl || (this._gl = { mag: 1, wide: 0, dir: new THREE.Vector3() }), V = this.view, on = this.scope.active, pip = !on && V.active && V.gun && V.gun.pipDisc && V.gun.pipDisc.visible;
    const t = on ? half(this.scope.aim.fov) : pip ? half(c.fov) / V.pipZoom : half(c.fov); G.mag = 0.81 / t; if (G.mag < 1.2) return null;
    G.wide = Math.atan(pip ? t * 0.6 : t * Math.hypot(1, c.aspect)); c.getWorldDirection(G.dir); return G;
  }
  // How near the lens anything is drawn. Depth is kept far finer the further off that begins, and from high up what lies flat on the
  // ground (slabs, painted lines) would flicker against it: so as far off as there is nothing in the way. (Water is in the way too: just over
  // the sea, going by the bed far below, the surface in front of the lens was cut off and the bottom showed along the foot of the picture.)
  clearance() {
    const c = this.camera, p = c.position, W = this.world; let free = Math.min(4, p.y - Math.max(W.heightAt(p.x, p.z), W.waterLevel(p.x, p.z, p.y))), k = 0.1; if (this.player.under || this.player.fp || this.state !== 'play') free = 0;
    if (free > 0.7) { for (const q of this.physics.query(p.x - 3, p.z - 3, p.x + 3, p.z + 3)) { if (!q.alive) continue; const x = q.type === 'cyl' ? Math.max(0, Math.hypot(p.x - q.x, p.z - q.z) - q.r) : Math.hypot(Math.max(q.minX - p.x, 0, p.x - q.maxX), Math.max(q.minZ - p.z, 0, p.z - q.maxZ)), y = Math.max(q.minY - p.y, 0, p.y - q.maxY), d = Math.hypot(x, y); if (d < free) { free = d; if (free < 0.7) break; } }
      const h = this.player.pos; free = Math.min(free, Math.max(0, Math.hypot(h.x - p.x, h.y + 1 - p.y, h.z - p.z) - (this.player.riding ? 5 : this.player.chute ? 2.4 : 1))); }
    if (free > 2.6) k = 0.8; else if (free > 1.4) k = 0.4; else if (free > 0.7) k = 0.2;
    if (c.near !== k) { c.near = k; c.updateProjectionMatrix(); }
  }

  // Each biome has its own haze (misty swamp, bright desert...) that blends as you travel.
  updateAtmosphere(dt, high = 0) { // high: how far the haze is pushed back for a view from the air

    const cam = this.camera.position;
    const k = dt > 0 ? 1 - Math.exp(-1.5 * dt) : 1;
    const local = this.world.fogAt(cam.x, cam.z, this._fogC || (this._fogC = new THREE.Color()));
    this.fogBase.lerp(this._fogC, k);
    this.fogNear = lerp(this.fogNear ?? local.near, lerp(local.near, 600, high), k);
    this.fogFar = lerp(this.fogFar ?? local.far, lerp(local.far, 2600, high), k);
    const fog = this.scene.fog; this.viewNow = lerp(this.viewNow ?? this.viewScale, this.viewScale, k); // (how far things are drawn in full: the haze has nothing to do with it)
    fog.color.copy(this.fogBase);
    if (this.tod && this.tod.fk) fog.color.lerp(this.todFog, this.tod.fk);
    const wx = this.wx;
    fog.near = this.fogNear; fog.far = this.fogFar;
    // the weather's haze takes the light of the hour: grey cloud by day, but the same murk is near black
    // at night, never a pale wall on the horizon
    if (wx && wx.fk) {
      const lk = this.tod ? (this.tod.light ?? 1) : 1, wc = (this._wxc || (this._wxc = new THREE.Color())).copy(this.wxFog).multiplyScalar(lk);
      if (this.tod && this.tod.fk) wc.lerp(this.todFog, (1 - lk) * 0.85);
      fog.color.lerp(wc, wx.fk); fog.near *= wx.near; fog.far *= wx.far;
    }
    const mist = this.stage.on && this.stage.mist; if (mist) { fog.color.copy(mist.color); fog.near = mist.near; fog.far = mist.far; }
    if (this.world.lab) this.world.lab.haze(dt, this); // (the air on each floor of the station)
    // a thermal sight sees no further than the eye: what is far off sinks into the same cold grey as the sky behind it
    if (this.optic === 'thermal') fog.color.setRGB(0.05, 0.05, 0.05);
    this.seeFar = fog.far; if (this.deep) this.deep.update(dt, this);
    if (this.nvg || this.optic === 'thermal') this.autoGain(dt);
    // (a thermal sight set for sunlit ground shows a room as a black hole: under a roof it turns itself up, as it does at night)
    if (this.optic === 'thermal') {
      const e = this.player && !this.recon.drone.on ? this.player.pos : cam; // (his own place: the camera behind him may still be outside the door)
      this.thIn = damp(this.thIn || 0, this.world.houses.some((h) => e.x > h.minX && e.x < h.maxX && e.z > h.minZ && e.z < h.maxZ && e.y > h.y0 && e.y < h.top - 1) ? 1 : 0, 2.5, dt);
    }
    if (this.nvg || this.optic === 'thermal') this.opticLight();
    this.world.setSkyHorizon(fog.color);
    this.weather.update(dt, cam, this.world.biomeAt(cam.x, cam.z), this.post.tall, wx ? wx.rain : 0, this.world.dry || (this.world.dry = [...this.world.houses, ...(this.world.covers || [])]), clamp((this.world.coastAt(cam.x, cam.z) - 4) / 14, 0, 1) * clamp(1 - (cam.y - this.world.heightAt(cam.x, cam.z) - 14) / 16, 0, 1), this.world.ashore(cam.x, cam.z)); this.weather.see(this.optic, !!(this.tod && this.tod.night));
    { const b = this.player && this.player.ride; if (!(b && b.boat && !b.dead)) this.wake.update(dt, this, null, 0); } // (what is left of it fades; under way, whichever boat it is sees to it itself: boat.js)
    if (this.player && this.player.under) this.weather.hide(); // (no rain, snow or falling leaves under water)
    // rain hiss (audio.setRain) is off for now: the white noise sounded bad
  }

  // advance the simulation (also used by automated tests)
  step(dt) {
    const input = this.input;
    { // (own: by his own clock, whatever the world does: reflex.js)
      const own = dt; this.real += own; dt = this.film.on ? this.film.tick(own) : this.reflex.tick(own); this.time += dt; this.dialGain(dt);
      if (this.coming.length) { const now = this.coming.filter((c) => c.t <= this.time); if (now.length) { this.coming = this.coming.filter((c) => c.t > this.time); for (const c of now) c.fn(); } }
      if ((this.clockT = (this.clockT || 0) - dt) <= 0) { this.clockT = 0.25; this.showClock(); }
      if (this.cycle) {
        this.save.clock = (this.clock() + dt * 24 / (20 * 60)) % 24; this.world.skyUniforms.sunDir.value.copy(sunAt(this.save.clock, this.sunDir)); // (every frame: it never stands still, and never jumps)
      }
      const turning = !WX[this.settings.weather]; if (turning) this.turnWeather(dt);
      if ((this.cycle || turning) && (this.todT = (this.todT || 0) - dt) <= 0) {
        this.todT = 0.5; const wx = this.sky(), t = this.cycle ? todAt(this.save.clock) : TOD[this.settings.tod] || TOD.day;
        if (this.cycle || this.wx !== wx) this.applyTod(t, wx);
      }
      if (this.player.ship) this.player.ship.update(dt);
    this.player.update(own, this.film.hands(input)); this.film.frame(own);
      const bike = this.player.bike;
      if (bike && bike !== this.player.ride) bike.update(dt, null);
      this.mate.update(dt); this.k9.update(dt); this.wolf.update(dt); this.bandit.update(dt); this.campaign.update(dt); this.air.update(dt); this.raid.update(dt); this.extract.update(dt); this.world.rooms.update(dt, this); this.torches.update(dt);
      this.mines.update(dt); this.supplies.update(dt);
      this.loot.update(dt, this.player.pos);
      updateRounds(this, dt, own); this.rockets.update(dt);
      this.effects.eye = this.camera.position; this.effects.update(dt, own); this.effects.blasts.update(dt, this); this.debris.update(dt); this.wreckage.update(dt); this.campaign.c4.follow();
      this.audio.ambience(dt, this.player);
      { // the soundscape round the camera
        const c = this.camera.position, inside = this.world.houses.some((h) => h.top !== undefined && c.x > h.minX && c.x < h.maxX && c.z > h.minZ && c.z < h.maxZ && c.y < h.top && (!h.deep || c.y > h.y0));
        this.audio.scape(dt, { w: this.world.biomeAt(c.x, c.z), land: this.world.ashore(c.x, c.z), night: !!(this.tod && this.tod.night), gust: gustAt(c.x, c.z, this.world.time), indoor: inside });
      }
    }
  }


}

try {
  const t0 = performance.now();
  const game = new Game(); await game.boot(); if (/[?&]bench\b/.test(location.search)) (await import('./bench.js')).bench(game);
  window.__bootMs = Math.round(performance.now() - t0);
} catch (e) {
  // Most likely WebGL is unavailable (disabled GPU acceleration, very old browser).
  console.error(e);
  document.getElementById('loading').remove();
  const m = document.getElementById('menu');
  m.classList.remove('hidden');
  m.classList.add('fail'); m.innerHTML = `<div class="brand z"><h1>REAPER</h1><p>OPERATION NOX</p></div><p>The game could not start. ${document.createElement('canvas').getContext('webgl2') ? 'Close other tabs and apps, then reload the page.' : 'It needs WebGL: check that hardware acceleration is enabled in your browser settings, then reload.'}</p>`;
}
