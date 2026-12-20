// REAPER: open-world tactical shooter. One operator, one island, an occupying private army.
import { makeCanopy } from './player.js';
import { missileMesh } from './airdefence.js';
import { beam } from './soldier.js';
import { glow, LIGHT_MATS } from './lamps.js';
import * as THREE from 'three/webgpu';
import { Helicopter } from './heli.js';
import { HEAT } from './body.js';
import { mulberry32, lerp } from './util.js';
import { World } from './world.js';
import { Physics } from './physics.js';
import { Recon } from './recon.js';
import { ViewModel } from './viewmodel.js';
import { Perf } from './perf.js';
import { Scope } from './scope.js';
import { Effects } from './effects.js';
import { Audio } from './audio.js';
import { HUD } from './hud.js';
import { Loot } from './loot.js';
import { Player } from './player.js';
import * as WEAPONS_MOD from './weapons.js';
import { WEAPON_IDS, RARITY, updateRounds, clearRounds } from './weapons.js';
import { Gun } from './guns.js';
import { buildBikeMesh } from './vehicle.js';
import { Weather } from './weather.js';
import { Campaign, loadSave, clearSave } from './campaign.js';
import { FINALE } from './story.js';
import { TOUCH, TouchControls } from './touch.js';
import { TIERS, tierOf, createRenderer, Post, Governor, isWebGPU } from './gfx.js';
import { Atmosphere } from './atmos.js';
import { CANOPY_U } from './canopy.js';

const OWN = 2; // render layer of the player and what they ride
// Ambient light comes mostly from the sky's environment map; the hemisphere light only tops it up a little.
const AMBIENT_HEMI = 0.3, ENV_INTENSITY = 0.85;
const _sx = new THREE.Vector3(), _sy = new THREE.Vector3();

// Hidden objects keep stale matrices until they are shown again; with thousands of props,
// far-off loot and bots in the scene, not walking them every frame is a big saving.
const updateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;
THREE.Object3D.prototype.updateMatrixWorld = function (force) { if (this.visible) updateMatrixWorld.call(this, force); };

// The hour the operation runs at: where the sun stands, its colour, and the tint of the sky and haze.
const TOD = {
  dawn: { dir: [0.8, 0.3, 0.52], sun: '#ffc690', si: 2.7, sky: '#c4cede', ground: '#6a604c', hi: 1.75, fog: '#f0c6a2', fk: 0.38, top: '#4b6c97', mid: '#d6b49d', exp: 1.08 },
  day: { dir: [0.45, 0.75, 0.35], sun: '#fff1d6', si: 2.6, sky: '#cfe0f0', ground: '#6d6a4c', hi: 1.55, fog: '#cfe7fa', fk: 0, top: '#3f6f9f', mid: '#93b1c8', exp: 1.05 },
  night: { dir: [-0.35, 0.62, 0.55], sun: '#a9bde0', si: 0.6, sky: '#55678a', ground: '#22282d', hi: 0.6, fog: '#0b1019', fk: 1, top: '#03070f', mid: '#0a1322', exp: 0.95, night: true, light: 0.1 },
  dusk: { dir: [-0.78, 0.26, -0.5], sun: '#ffa868', si: 2.6, sky: '#bcc0d4', ground: '#665649', hi: 1.7, fog: '#e6a982', fk: 0.42, top: '#3c5585', mid: '#d59f84', exp: 1.08 },
};
// The weather: how much of the sun gets through, the haze it brings in, and what it does to eyes and ears.
const WX = {
  clear: { sun: 1, hemi: 1, fog: null, fk: 0, near: 1, far: 1, cover: 0, rain: 0, sight: 1, hear: 1 },
  overcast: { sun: 0.42, hemi: 1.0, exp: 0.96, fog: '#b8bec3', fk: 0.55, near: 0.7, far: 0.8, cover: 0.75, rain: 0, sight: 0.9, hear: 1 },
  rain: { sun: 0.25, hemi: 0.82, exp: 0.9, fog: '#9da6ac', fk: 0.7, near: 0.45, far: 0.58, cover: 1, rain: 1, sight: 0.72, hear: 0.6 },
};
// The day in key frames (hour, preset); in between, the light is blended from the two either side.
const DAY = [[0, 'night'], [4.8, 'night'], [6.6, 'dawn'], [9, 'day'], [15.5, 'day'], [18.4, 'dusk'], [20, 'night'], [24, 'night']];
const _ca = new THREE.Color(), _cb = new THREE.Color();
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
const DEFAULTS = { weather: 'clear', tod: 'day', sens: 1, ads: 0.7, raw: true, quality: 'high', fps: false, fov: 78, volume: 0.7, difficulty: 'easy', touchSens: 1 };
// Bumped when the defaults change in a way every player should get once: saved settings from before
// are moved onto the new defaults for those keys (choices made afterwards are kept).
const SETTINGS_REV = 3, REV_KEYS = { 2: { difficulty: 'easy', quality: 'high' }, 3: { quality: 'high' } };
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('reaper-settings') || '{}'), rev = saved.rev || 1;
    for (let r = rev + 1; r <= SETTINGS_REV; r++) Object.assign(saved, REV_KEYS[r] || {});
    saved.rev = SETTINGS_REV;
    return { ...DEFAULTS, ...saved };
  } catch (e) { return { ...DEFAULTS, rev: SETTINGS_REV }; }
}
// One spec drives both the main-menu and the pause-menu settings panels.
const SETTINGS = [
  { k: 'difficulty', group: 'Gameplay', label: 'Difficulty', type: 'select', opts: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['realistic', 'Realistic (few hits kill, both ways)']] },
  { k: 'touchSens', group: 'Mouse & aim', only: 'touch', label: 'Look sensitivity', type: 'range', min: 0.2, max: 3, step: 0.01, fmt: (v) => v.toFixed(2) },
  { k: 'sens', group: 'Mouse & aim', only: 'mouse', label: 'Mouse sensitivity', type: 'range', min: 0.1, max: 3, step: 0.01, fmt: (v) => v.toFixed(2) },
  { k: 'ads', group: 'Mouse & aim', label: 'Aim-down-sights sensitivity', type: 'range', min: 0.2, max: 1.5, step: 0.01, fmt: (v) => v.toFixed(2) },
  { k: 'fov', group: 'Mouse & aim', label: 'Field of view', type: 'range', min: 60, max: 100, step: 1, fmt: (v) => `${Math.round(v)}°` },
  { k: 'volume', group: 'Display & sound', label: 'Volume', type: 'range', min: 0, max: 1, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` },
  { k: 'raw', group: 'Mouse & aim', only: 'mouse', label: 'Raw mouse input (no OS acceleration)', type: 'check' },
  { k: 'weather', group: 'World', label: 'Weather', type: 'select', opts: [['clear', 'Clear'], ['overcast', 'Overcast'], ['rain', 'Rain']] },
  { k: 'tod', group: 'World', label: 'Time of day', type: 'select', opts: [['dawn', 'Dawn'], ['day', 'Midday'], ['dusk', 'Dusk'], ['night', 'Night (L: nods, thermal)'], ['cycle', 'Day and night cycle']] },
  { k: 'quality', group: 'Display & sound', label: 'Graphics', type: 'select', opts: [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']] },
  { k: 'fps', group: 'Display & sound', label: 'Show FPS', type: 'check' },
];
const GROUPS = ['Gameplay', 'World', 'Mouse & aim', 'Display & sound'];
function settingsHTML() {
  const row = (d) => {
    let ctl;
    if (d.type === 'range') ctl = `<input data-set="${d.k}" type="range" min="${d.min}" max="${d.max}" step="${d.step}" /><em data-val="${d.k}"></em>`;
    else if (d.type === 'check') ctl = `<input data-set="${d.k}" type="checkbox" />`;
    else ctl = `<select data-set="${d.k}">${d.opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
    return `<label><span>${d.label}</span>${ctl}</label>`;
  };
  const mine = (d) => !d.only || d.only === (TOUCH ? 'touch' : 'mouse');
  return GROUPS.map((gr) => `<div class="sgroup"><h4>${TOUCH && gr === 'Mouse & aim' ? 'Aim' : gr}</h4>${SETTINGS.filter((d) => d.group === gr && mine(d)).map(row).join('')}</div>`).join('');
}
// Controls by what they are for, drawn as key caps.
const CONTROL_GROUPS = [
  ['Movement', [['W A S D', 'move'], ['Space', 'jump · vault · climb'], ['Shift', 'sprint'], ['C / Ctrl', 'crouch · slide from a sprint'], ['X', 'prone'], ['Q', 'swap shoulder']]],
  ['Combat', [['LMB', 'fire · use item'], ['RMB', 'aim down sights'], ['Q / E', 'lean while aiming'], ['Shift', 'zoom in while aiming'], ['R', 'reload'], ['Z', 'semi / full auto'], ['F', 'frag: hold to aim, release'], ['Mouse 3', 'knife takedown'], ['G', 'interrogate from behind · drag body']]],
  ['Recon & kit', [['Aim / drone', 'enemies get marked on the map'], ['N', 'recon drone'], ['L', 'nods · thermal'], ['1 – 5', 'rifle · SMG · shotgun · sniper · pistol'], ['V', 'MK18 magnifier in / out'], ['H', 'helicopter beside you'], ['6 – 7', 'dressing · plate'], ['8 9 0', 'frag · smoke · flashbang'], ['−', 'lure dart pistol']]],
  ['Vehicles', [['E', 'interact · drive · fly'], ['B', 'call the motorbike'], ['Heli', 'mouse heading · Space / C up, down · F flares'], ['Chute', 'Space opens · A / D steer · S flare']]],
  ['Interface', [['M', 'map · click for a waypoint'], ['Tab', 'track another base'], ['J', 'mission briefing'], ['Esc', 'pause']]],
];
// The same, for a touch screen.
const TOUCH_GROUPS = [
  ['Movement', [['Left thumb', 'move: touch anywhere on the left'], ['Push out', 'past the ring to sprint'], ['▲', 'jump · vault · climb'], ['▼', 'crouch · again for prone · again to stand']]],
  ['Combat', [['Right thumb', 'look: drag anywhere on the right'], ['Fire', 'hold to fire, drag to aim'], ['Aim', 'aim down sights on / off'], ['Reload', 'reload'], ['Knife', 'shows when a takedown is on']]],
  ['Kit', [['Hotbar', 'tap a slot to switch'], ['Use', 'pick up · drive · hold to open · hold to apply a dressing or plate'], ['Grab', 'drag a body · interrogate'], ['3×', 'MK18 magnifier in / out'], ['Nods / Drone', 'under the minimap'], ['⋯', 'bike, fire mode and the rest']]],
  ['Interface', [['Minimap', 'tap for the map'], ['Map', 'tap to set a waypoint'], ['Objective', 'tap for the briefing'], ['II', 'pause']]],
];
function controlsHTML() {
  const CONTROL_GROUPS_ = TOUCH ? TOUCH_GROUPS : CONTROL_GROUPS;
  const keys = (k) => k.split(' / ').map((x) => `<kbd>${x}</kbd>`).join('<i>/</i>');
  return CONTROL_GROUPS_.map(([gr, rows]) => `<div class="cgroup"><h4>${gr}</h4>${rows.map(([k, v]) => `<div class="crow"><span class="keys">${keys(k)}</span><span>${v}</span></div>`).join('')}</div>`).join('');
}


class Input {
  constructor(dom) {
    this.keys = new Set(); this.pressed = new Set();
    this.mouse = { l: false, r: false, m: false }; this.mPressed = { l: false, r: false };
    this.dx = 0; this.dy = 0; this.wheel = 0; this.locked = false;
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
      if (!this.locked || TOUCH) return;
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
      if (!this.locked || TOUCH) return;
      if (e.button === 0) { this.mouse.l = true; this.mPressed.l = true; }
      if (e.button === 2) { this.mouse.r = true; this.mPressed.r = true; }
      if (e.button === 1) { this.pressed.add('MouseMiddle'); this.mouse.m = true; e.preventDefault(); }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.l = false; if (e.button === 2) this.mouse.r = false; if (e.button === 1) this.mouse.m = false; });
    addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => { this.keys.clear(); this.mouse.l = this.mouse.r = this.mouse.m = false; });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom;
      if (!this.locked) { this.mouse.l = this.mouse.r = this.mouse.m = false; this.keys.clear(); }
    });
  }
  down(c) { return this.keys.has(c); }
  hit(c) { return this.pressed.has(c); }
  endFrame() { this.pressed.clear(); this.mPressed.l = this.mPressed.r = false; this.dx = this.dy = 0; this.wheel = 0; }
}

// Hints on the loading screen.
const TIPS = [
  'Crouch to halve the noise you make. Go prone and patrols may walk right past.',
  'Hold the crosshair on an enemy, or catch him in the drone\'s camera, and he stays marked on the map until he is dead.',
  ['Hold Shift while aiming to zoom in a little further.', 'Aimed in, a quick tap anywhere on the right fires; a drag moves the sights.'],
  'Raise the alarm and reinforcements will come up the road.',
  ['Press N to scout a base from the air before you go in.', 'Tap the drone button under the minimap to scout a base from the air before you go in.'],
  ['The lure dart pistol plants a beeping dart: the nearest guard walks over to it. Then finish them quietly with the middle mouse button.', 'Fire the lure dart pistol to plant a beeping dart: the nearest guard walks over to it. Then finish them quietly with the KNIFE button.'],
  ['Sprint, then press C to slide into cover.', 'Sprint, then tap ▼ to slide into cover.'],
  'Rounds take time to fly and drop with range: lead a running man, and aim a touch high far off.',
  'Hurt? A field dressing puts you back to full health.',
  'Your plates stop most of a hit to the chest, but they crack. Slide a fresh one in from the hotbar.',
  'The last three rounds in each magazine are tracers. When you see them, reload.',
  'Lie still in long grass and a patrol can walk right past you.',
  'Hide the body, but the blood stays where he fell. Guards notice it.',
  'A suppressed shot from far away leaves them guessing where it came from. A miss that cracks past a guard does not.',
];
// Update the loading screen, then wait until it has been drawn. (The timer is for hidden tabs, which never draw.)
function loading(part, stage) {
  document.getElementById('loadBar').style.transform = `scaleX(${part})`;
  document.getElementById('loadStage').textContent = stage;
  return new Promise((go) => { setTimeout(go, 250); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go))); });
}

class Game {
  // Build everything a piece at a time, so the loading screen can show how far along it is.
  async boot() {
    const tip = TIPS[Math.floor(Math.random() * TIPS.length)];
    document.getElementById('loadTip').textContent = Array.isArray(tip) ? tip[TOUCH ? 1 : 0] : tip;
    await loading(0.08, 'Charting the island');
    this.save = loadSave(); // the island is generated from the saved seed, so a campaign keeps its map
    this.rng = mulberry32(this.save.seed);
    this.time = 0; this.gpuFrames = 0; this.gpuPending = false;
    this.state = 'menu';

    this.settings = loadSettings();
    const r = (this.renderer = await createRenderer());
    this.webgpu = isWebGPU(r);
    document.getElementById('app').appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#cfe7fa', 90, 420); // its colour and range drive the aerial perspective:
    this.atmos = new Atmosphere(); this.scene.fogNode = this.atmos.node;
    this.camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, 0.1, 3000);

    const hemi = (this.hemi = new THREE.HemisphereLight('#cfe0f0', '#6d6a4c', 1.55));
    this.scene.add(hemi);
    const sun = (this.sun = new THREE.DirectionalLight('#fff1d6', 2.6));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sun.shadow.autoUpdate = false; // refreshed every few frames, see frame()
    sc.left = -50; sc.right = 50; sc.top = 50; sc.bottom = -50; sc.near = 1; sc.far = 400;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
    this.sunDir = new THREE.Vector3(0.45, 0.75, 0.35).normalize();
    this.scene.add(sun); this.scene.add(sun.target);
    sc.layers.enable(3); // (a shadow camera only uses its own layers when it has more than the default one)
    sc.layers.enable(OWN); this.camera.layers.enable(OWN);

    this.world = new World(this.scene, this.rng);
    this.weather = new Weather(this.scene);
    await loading(0.3, 'Building bases and roads');
    this.physics = new Physics(this.world);
    this.world.populate(this.physics);
    await loading(0.52, 'Stocking supplies');
    this.effects = new Effects(this.scene);
    this.audio = new Audio(); this.audio.game = this;
    this.loot = new Loot(this);
    this.hud = new HUD(this);
    this.hud.renderMapImage();
    this.loot.spawnInitial();

    await loading(0.66, 'Preparing your gear');
    this.player = new Player(this);
    this.recon = new Recon(this);
    this.scope = new Scope(this);
    this.view = new ViewModel(this);
    this.view.preload(WEAPON_IDS, RARITY.length);
    await loading(0.8, 'Deploying enemy patrols');
    this.bots = []; // every enemy soldier
    this.campaign = new Campaign(this, this.save);
    this.actors = [this.player, ...this.bots];

    this.input = new Input(r.domElement);
    this.touch = TOUCH ? new TouchControls(this) : null;
    this.timer = new THREE.Timer();
    this.menuT = 0;

    // Fit the canvas to the window. Phones turning to landscape fire 'resize' before the new size is
    // known (or not at all, in some in-app browsers), which left the scene drawn at portrait size with
    // a black band beside it: so every frame also checks that the canvas still matches the window.
    // The canvas itself is stretched over the whole screen by CSS (style.css), and its size on the page
    // is what is read here, not innerWidth: Chrome on Android can go on reporting the portrait width
    // for innerWidth after the phone is turned, while the page itself is laid out in landscape.
    this.fit = () => {
      const c = r.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight;
      if (w === this.fitW && h === this.fitH) return;
      this.fitW = w; this.fitH = h;
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      r.setSize(w, h, false);
    };
    this.fitW = innerWidth; this.fitH = innerHeight;
    addEventListener('resize', this.fit);
    addEventListener('orientationchange', () => setTimeout(this.fit, 250));
    if (window.visualViewport) visualViewport.addEventListener('resize', this.fit);
    this.fogBase = new THREE.Color('#cfe7fa');
    this.perf = new Perf(() => this.applyDetail());
    // 60 frames a second first: the resolution governor gives up pixels, and only once it is down to its
    // floor does the frame-rate guard start shortening the view and thinning the grass
    this.post = new Post(this);
    this.gov = new Governor((s) => this.post.setScale(s));
    this.perf.canLower = () => this.gov.scale <= this.gov.min + 1e-3;
    this.setupUI();
    this.applySettings();
    await loading(0.92, 'Final checks');
    await this.warmUp();
    this.renderCareer();
    r.setAnimationLoop(() => this.frame());
    window.__game = this; window.__W = WEAPONS_MOD;
    await this.settle();
    this.perf.reset(); this.applyDetail();
    await loading(1, 'Ready');
    await new Promise((go) => setTimeout(go, 450)); // let the bar fill
    const el = document.getElementById('loading');
    document.getElementById('menu').classList.remove('hidden');
    el.classList.add('done');
    setTimeout(() => el.remove(), 800);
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
    this.player.baseFov = st.fov;
    this.audio.setVolume(st.volume);
    const q = tierOf(st.quality);
    if (this.quality !== q) this.setTier(q);
    document.getElementById('fps').style.display = st.fps ? 'block' : 'none';
    // the hour: sun, sky and haze
    this.cycle = st.tod === 'cycle';
    const wx = WX[st.weather] || WX.clear, t = this.cycle ? todAt(this.clock()) : TOD[st.tod] || TOD.day;
    if (this.tod !== t || this.wx !== wx) this.applyTod(t, wx);
    for (const el of document.querySelectorAll('[data-set]')) {
      const k = el.dataset.set;
      if (el.type === 'checkbox') el.checked = !!st[k]; else el.value = st[k];
    }
    for (const el of document.querySelectorAll('[data-val]')) {
      const d = SETTINGS.find((x) => x.k === el.dataset.val);
      el.textContent = d.fmt(Number(st[d.k]));
    }
    localStorage.setItem('reaper-settings', JSON.stringify(st));
  }

  // The hour: sun, sky and haze (a preset, or one blended from two of them as the day goes by).
  applyTod(t, wx) {
    const night = !!(this.tod && this.tod.night);
    this.tod = t; this.todFog = new THREE.Color(t.fog); this.wx = wx; this.wxFog = new THREE.Color(wx.fog || '#fff');
    this.sunDir.set(...t.dir).normalize(); this.sun.color.set(t.sun); this.sun.intensity = t.si * wx.sun;
    this.hemi.color.set(t.sky); (this.hemiCol || (this.hemiCol = new THREE.Color())).copy(this.hemi.color); this.hemi.groundColor.set(t.ground); this.hemi.intensity = this.hemiBase = t.hi * wx.hemi; this.world.skyUniforms.uCover.value = wx.cover;
    const u = this.world.skyUniforms; u.sunDir.value.copy(this.sunDir); u.top.value.set(t.top); u.mid.value.set(t.mid);
    this.exposure = t.exp * (wx.exp || 1); this.setOptic(this.optic === 'nvg' && !t.night ? 'off' : this.optic); this.sun.shadow.needsUpdate = true;
    const light = (t.light ?? 1) * (wx.cover ? 1 - wx.cover * 0.3 : 1); u.uLight.value = light; this.weather.setLight(light); this.effects.light = light;
    // the sky's light on the world (image-based lighting): redrawn now, or for the passing hours of the
    // day-and-night cycle at most every few seconds
    this.hemi.intensity = this.hemiBase * AMBIENT_HEMI;
    this.envDirty = true;
    if (night !== !!t.night && this.state === 'play' && this.hud) this.hud.toast(t.night ? (TOUCH ? 'Night falls: nods button under the minimap' : 'Night falls: L for nods') : 'First light', 3);
  }
  updateEnvironment() {
    this.envDirty = false; this.envAt = performance.now();
    const ground = (this._envG || (this._envG = new THREE.Color())).copy(this.hemi.groundColor).multiplyScalar(0.35 * (this.world.skyUniforms.uLight.value));
    this.scene.environment = this.world.skyObj.environment(this.renderer, ground, this.quality.envSize);
    this.scene.environmentIntensity = ENV_INTENSITY;
  }
  // The campaign's clock, in hours: 40 minutes of play make a day.
  clock() { return this.save.clock ?? (this.save.clock = 6.2); }

  // Optics: bare eyes, night vision (modern white-phosphor tubes, a cool blue-white with a fine grain; only
  // worth it at night) and a white-hot thermal sight (bodies glow, the land a cool grey, the sky black).
  // Switched from the player (see player.js).
  setOptic(mode = 'off') {
    this.optic = mode; this.nvg = mode === 'nvg';
    const th = mode === 'thermal', night = !!(this.tod && this.tod.night);
    this.renderer.toneMappingExposure = (this.exposure || 1) * (this.nvg ? 7 : th ? (night ? 3.4 : 0.5) : 1);
    this.post.u.nvg.value = this.nvg ? 1 : 0; this.post.u.thermal.value = th ? 1 : 0; // tinted in the post pass (gfx.js)
    HEAT.value = th ? 1 : 0;
    for (const m of LIGHT_MATS) m.visible = !th;
    if (this.world.skyUniforms) this.world.skyUniforms.uThermal.value = th ? 1 : 0;
    const el = document.getElementById('nvg'); el.classList.toggle('on', mode !== 'off'); el.classList.toggle('thermal', th);
  }
  // A graphics setting: resolution, multisampling and post effects, shadows, and how much grass and
  // foliage the world draws (see TIERS in gfx.js).
  setTier(q) {
    this.quality = q;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.ratio));
    this.post.build(q, this.view);
    this.gov.reset(1, q.minScale); this.post.setScale(1);
    const sh = this.sun.shadow, span = q.shadowSpan / 2, sc = sh.camera;
    if (sh.mapSize.x !== q.shadow) { sh.mapSize.set(q.shadow, q.shadow); if (sh.map) { sh.map.dispose(); sh.map = null; } }
    sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.updateProjectionMatrix();
    sh.radius = q.softShadow; sh.needsUpdate = true;
    this.world.setTier(q);
    this.perf.reset(); this.applyDetail();
  }
  // The frame-rate guard (perf.js) may shorten the view and take the grass away.
  applyDetail() {
    this.world.setGrass(this.perf.cur.grass);
    this.viewScale = this.quality.view * this.perf.cur.view;
  }

  // Draw everything once while the menu loads, so no shader compile or geometry upload
  // interrupts the match the first time something comes into view.
  async warmUp() {
    const hidden = [], culled = [], r = this.renderer;
    // the player's guns, the motorbike and grenades do not exist yet, so add stand-ins
    const piece = new THREE.Mesh(this.campaign.fragGeo, this.campaign.fragMat);
    piece.castShadow = true; this.scene.add(piece);
    for (const id of WEAPON_IDS) for (let k = 0; k < RARITY.length; k++) piece.add(new Gun(id, k, true).group, new Gun(id, k, true, true).group);
    piece.add(buildBikeMesh().root);
    // and what only shows up later: canopy, missile and flare, weapon lights, glare and light pools
    piece.add(makeCanopy(), missileMesh(), beam(), new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
    piece.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glow(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -4 })));
    this.scene.traverse((o) => {
      if (!o.visible) { o.visible = true; hidden.push(o); }
      if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); }
    });
    this.camera.position.set(0, 80, 0);
    this.sun.shadow.needsUpdate = true;
    const vm = this.view;
    vm.scene.traverse((o) => { if (!o.visible) { o.visible = true; hidden.push(o); } if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    // pipelines are built in the background first (WebGPU), then everything is drawn once as in play
    try { await this.post.world.compileAsync(r); if (this.post.vmPass) await this.post.vmPass.compileAsync(r); } catch (e) { console.warn('warm-up compile', e); }
    this.post.render(this.camera, true);
    this.scene.remove(piece);
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
  }

  renderCareer() {
    const c = this.save, el = document.getElementById('career'), n = this.campaign.bases.length;
    const begun = c.time > 5;
    document.getElementById('playBtn').textContent = begun ? 'CONTINUE' : 'DEPLOY';
    document.getElementById('newBtn').classList.toggle('hidden', !begun);
    el.style.display = begun ? '' : 'none';
    const rows = [[`${c.cleared.length}/${n}`, 'Bases liberated'], [c.kills, 'Kills'], [c.deaths, 'Deaths'], [`${Math.floor(c.time / 60)} min`, 'In the field']];
    el.innerHTML = rows.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
  }

  setupUI() {
    for (const el of document.querySelectorAll('[data-settings]')) el.innerHTML = settingsHTML();
    for (const el of document.querySelectorAll('[data-controls]')) el.innerHTML = controlsHTML();
    // pause menu tabs
    for (const b of document.querySelectorAll('#pause .pz-tab')) b.addEventListener('click', () => {
      for (const x of document.querySelectorAll('#pause .pz-tab')) x.classList.toggle('on', x === b);
      for (const p of document.querySelectorAll('#pause .pz-pane')) p.classList.toggle('hidden', p.dataset.pane !== b.dataset.tab);
    });
    document.getElementById('playBtn').addEventListener('click', () => this.start());
    document.getElementById('newBtn').addEventListener('click', () => { clearSave(); location.reload(); });
    for (const el of document.querySelectorAll('[data-set]')) {
      const ev = el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        const k = el.dataset.set;
        this.settings[k] = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : parseFloat(el.value);
        this.applySettings();
      });
    }
    document.getElementById('resumeBtn').addEventListener('click', () => this.lock());
    // dev testing: drop beside a flyable helicopter (Camp Halberd's, or whichever is left)
    document.getElementById('heliBtn').addEventListener('click', () => {
      const C = this.campaign, hs = (C.helis || []).filter((h) => !h.dead);
      const h = hs.find((x) => C.bases.find((b) => b.tasks.includes(x.task))?.name === 'Camp Halberd') || hs[0];
      const pl = this.player;
      if (!h) { this.hud.toast('No flyable helicopter left'); this.lock(); return; }
      if (pl.riding) pl.dismount();
      const rx = Math.cos(h.yaw), rz = -Math.sin(h.yaw), x = h.pos.x + rx * 3, z = h.pos.z + rz * 3;
      pl.pos.set(x, this.physics.groundAt(x, z, h.pos.y + 2, 0.3), z); pl.vel.set(0, 0, 0);
      pl.yaw = pl.bodyYaw = h.yaw + Math.PI / 2;
      this.hud.toast(TOUCH ? 'Beside the helicopter: tap USE to fly' : 'Beside the helicopter: press E to fly', 3);
      this.lock();
    });
    // dev testing: a flyable helicopter of your own, set down side-on a good way off so its rotor clears you
    document.getElementById('heliSpawnBtn').addEventListener('click', () => { this.spawnHeli(); this.lock(); });
    this.spawnHeli = () => {
      const C = this.campaign, pl = this.player, W = this.world, P = this.physics;
      if (pl.riding) pl.dismount();
      // try ahead first, then round the player, on level dry ground with nothing in the way
      let spot = null;
      for (let ring = 0; ring < 3 && !spot; ring++) for (let i = 0; i < 12 && !spot; i++) {
        const a = pl.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6), r = 14 + ring * 6;
        const x = pl.pos.x - Math.sin(a) * r, z = pl.pos.z - Math.cos(a) * r, y = W.heightAt(x, z);
        if (W.inWater(x, z, y + 0.5)) continue;
        let ok = true;
        for (const [ox, oz] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5], [8, 0], [-8, 0]]) {
          const gy = P.groundAt(x + ox, z + oz, y + 6, 0.3);
          if (Math.abs(gy - y) > 1.2 || P.blockedAt(x + ox, z + oz, gy + 0.5, 1.2) || P.blockedAt(x + ox, z + oz, gy + 2.5, 1.2)) { ok = false; break; }
        }
        if (ok) spot = { x, z, a };
      }
      if (!spot) { this.hud.toast('No clear ground for a helicopter here'); return; }
      // the last one spawned goes, unless someone is in it
      if (this.devHeli && !this.devHeli.rider && !this.devHeli.dead) { const o = this.devHeli; o.dispose(); C.helis = C.helis.filter((h) => h !== o); C.vehicles = C.vehicles.filter((v) => v !== o); }
      const pos = new THREE.Vector3(spot.x, P.groundAt(spot.x, spot.z, W.heightAt(spot.x, spot.z) + 6, 0.5), spot.z);
      const task = { kind: 'heli', done: true, dev: true, pos, yaw: spot.a + Math.PI / 2, mesh: new THREE.Group(), solids: [] }; // done already: not an objective
      const h = new Helicopter(this, task); h.park();
      C.helis.push(h); C.vehicles.push(h); this.devHeli = h;
      this.hud.toast(TOUCH ? 'Helicopter ready: walk up and tap USE to fly' : 'Helicopter ready: walk up and press E to fly', 3);
    };
    // ---- dev: invincibility, and a drop near any place on the map ----
    const devPane = document.getElementById('devPane');
    this.renderDev = () => {
      const pl = this.player, C = this.campaign;
      const baseRows = C.bases.map((b, i) => `<button class="pz-btn dev-go" data-base="${i}"><span>${b.name}</span><small>${b.cleared ? 'liberated' : b.poi.type || ''}</small></button>`).join('');
      const others = this.world.pois.map((p, i) => [p, i]).filter(([p]) => p.type !== 'base' && p.name);
      const poiRows = others.map(([p, i]) => `<button class="pz-btn dev-go" data-poi="${i}"><span>${p.name}</span><small>${p.type || ''}</small></button>`).join('');
      devPane.innerHTML = `<div class="sgroup dev-g"><h4>Player</h4><button class="pz-btn dev-god${pl.god ? ' on' : ''}" id="devGod"><span>Invincible: nothing can kill you</span><small>${pl.god ? 'ON' : 'OFF'}</small></button></div>`
        + `<div class="sgroup dev-g"><h4>Bases <small>dropped outside, out of sight of the guards</small></h4>${baseRows}</div>`
        + (poiRows ? `<div class="sgroup dev-g"><h4>Other places</h4>${poiRows}</div>` : '');
    };
    devPane.addEventListener('click', (e) => {
      const btn = e.target.closest('button'); if (!btn) return;
      const pl = this.player, C = this.campaign;
      if (btn.id === 'devGod') { pl.god = !pl.god; if (pl.god) { pl.health = 100; pl.shield = 100; pl.wounds = 0; pl.legT = 0; } this.renderDev(); return; }
      const b = btn.dataset.base != null ? C.bases[+btn.dataset.base] : null, poi = b ? b.poi : this.world.pois[+btn.dataset.poi];
      if (!poi) return;
      // a ring round the place: far enough out that nobody sees the arrival, on dry level ground, clear of
      // every other base, starting on the side facing the middle of the island
      const R = b ? (poi.half || poi.r || 40) + 95 : (poi.r || poi.half || 30) + 25, a0 = Math.atan2(-poi.z, -poi.x);
      let spot = null;
      for (let ring = 0; ring < 3 && !spot; ring++) for (let i = 0; i < 16 && !spot; i++) {
        const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8), r = R + ring * 25, x = poi.x + Math.cos(a) * r, z = poi.z + Math.sin(a) * r;
        const y = this.world.heightAt(x, z);
        if (this.world.inWater(x, z, y + 0.5)) continue;
        if (Math.abs(this.world.heightAt(x + 2, z) - y) > 1.4 || Math.abs(this.world.heightAt(x, z + 2) - y) > 1.4) continue;
        if (C.bases.some((o) => o !== b && Math.hypot(o.poi.x - x, o.poi.z - z) < (o.poi.half || 40) + 70)) continue;
        spot = { x, z, y };
      }
      if (!spot) { this.hud.toast('No safe spot found near there'); return; }
      if (pl.riding) pl.dismount();
      if (pl.drag) pl.dropBody();
      pl.pos.set(spot.x, this.physics.groundAt(spot.x, spot.z, spot.y + 30, 0.3), spot.z); pl.vel.set(0, 0, 0);
      pl.yaw = pl.bodyYaw = Math.atan2(-(poi.x - spot.x), -(poi.z - spot.z)); pl.pitch = 0;
      if (b) C.tracked = b;
      this.hud.toast(`${b ? b.name : poi.name}: ${Math.round(Math.hypot(poi.x - spot.x, poi.z - spot.z))} m ahead`, 3);
      this.lock();
    });
    document.querySelector('#pause .pz-tab[data-tab="dev"]').addEventListener('click', () => this.renderDev());
    document.getElementById('quitBtn').addEventListener('click', () => { this.campaign.store(); location.reload(); });
    this.renderer.domElement.addEventListener('click', () => { if (this.state === 'play' && !this.input.locked) this.lock(); });
    const syncPause = () => {
      const paused = this.state === 'play' && !this.input.locked ;
      document.getElementById('pause').classList.toggle('hidden', !paused);
      if (paused) {
        const c = this.campaign, n = c.bases.length, sv = this.save, h = sv.clock ?? 0;
        const clock = this.settings.tod === 'cycle' ? `<div><b>${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}</b><span>Local time</span></div>` : '';
        document.getElementById('pzOp').innerHTML = `<div><b>${c.save.cleared.length}/${n}</b><span>Bases liberated</span></div><div><b>${c.save.kills || 0}</b><span>Kills</span></div>${clock}`;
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
    this.audio.init();
    this.state = 'play';
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    this.lock();
    this.campaign.insert();
  }

  onKill(killer, victim) {
    const p = this.player;
    if (victim !== p) {
      this.loot.dropFrom(victim, victim.dropItems());
      if (killer === p) p.kills++;
      this.campaign.onKill(killer, victim);
      return;
    }
    if (p.riding) p.dismount();
    this.recon.recall();
    setTimeout(() => this.killedInAction(killer), 2200);
  }

  overlay(cls, html) {
    this.state = 'over';
    document.exitPointerLock();
    if (this.touch) this.input.locked = false;
    const el = document.getElementById('endscreen');
    el.className = cls; el.innerHTML = html;
  }
  killedInAction(killer) {
    this.audio.defeat();
    const c = this.campaign;
    this.overlay('lose', `
      <div class="title">KILLED IN ACTION</div>
      <div class="sub">${this.player.deathCause === 'bleed' ? 'bled out' : killer ? `by a ${killer.name.toLowerCase()}` : this.player.deathCause === 'fall' ? 'killed by a fall' : this.player.deathCause === 'blast' ? 'caught in a blast' : 'by your own hand'}</div>
      <div class="stats"><div><b>${c.bases.filter((b) => b.cleared).length}/${c.bases.length}</b><span>Bases liberated</span></div><div><b>${this.player.kills}</b><span>Kills this session</span></div></div>
      <div class="btns"><button id="againBtn">REDEPLOY</button></div>
      <div class="career-line">You keep your gear and completed objectives. Garrisons will be back at full strength.</div>`);
  }
  finishCampaign() {
    setTimeout(() => {
      if (!this.player.alive) return;
      this.audio.victory();
      const c = this.save;
      this.overlay('win', `
        <div class="title">KESTREL LIBERATED</div>
        <div class="sub">Ironclad has been driven out</div>
        <div class="story">${FINALE.body.map((t) => `<p>${t}</p>`).join('')}<p class="sign">${FINALE.sign}</p></div>
        <div class="stats"><div><b>${c.kills}</b><span>Kills</span></div><div><b>${c.deaths}</b><span>Deaths</span></div><div><b>${Math.floor(c.time / 60)} min</b><span>In the field</span></div></div>
        <div class="btns"><button id="againBtn">KEEP PLAYING</button></div>`);
    }, 3500);
  }
  redeploy() {
    document.getElementById('endscreen').className = 'hidden';
    this.state = 'play';
    this.lock();
    if (!this.player.alive) { clearRounds(); this.campaign.redeploy(); }
  }

  frame() {
    this.timer.update(); const rawDt = this.timer.getDelta(); const dt = Math.min(0.05, rawDt);
    this.fit();
    if (this.settings.fps) {
      this.fpsAcc = (this.fpsAcc || 0) + rawDt; this.fpsN = (this.fpsN || 0) + 1;
      if (this.fpsAcc > 0.5) { document.getElementById('fps').textContent = Math.round(this.fpsN / this.fpsAcc) + ' FPS'; this.fpsAcc = 0; this.fpsN = 0; }
    }
    if (this.state !== 'menu') { this.gov.frame(rawDt); this.perf.frame(rawDt); }
    // the GPU's time per frame, read back every 20 frames where the device can measure it
    if (this.renderer.backend.trackTimestamp && ++this.gpuFrames >= 20 && !this.gpuPending) {
      const n = this.gpuFrames; this.gpuFrames = 0; this.gpuPending = true;
      this.renderer.resolveTimestampsAsync('render').then((ms) => { if (ms > 0) this.gov.gpu(ms / n); }, () => {}).finally(() => { this.gpuPending = false; });
    }
    this.frameN = (this.frameN || 0) + 1;
    if (this.frameN % Math.max(this.quality.shadowEvery, this.perf.cur.shadow - 1) === 0) this.sun.shadow.needsUpdate = true;
    this.post.u.time.value += dt;
    if (this.envDirty && (!this.envAt || performance.now() - this.envAt > (this.cycle ? 8000 : 0))) this.updateEnvironment();
    const input = this.input;
    if (this.touch) this.touch.update();
    if (this.state === 'menu') {
      this.menuT += dt;
      const a = this.menuT * 0.05;
      const hq = this.campaign.bases[0].poi; // circling Camp Halberd
      this.camera.position.set(hq.x + Math.cos(a) * 62, hq.h + 24, hq.z + Math.sin(a) * 62);
      this.camera.lookAt(hq.x, hq.h + 2, hq.z);
      this.updateAtmosphere(dt, true);
      this.world.update(dt, this.camera.position, this.scene.fog.far);
      this.shadows(this.sun.target.position.set(hq.x, hq.h, hq.z));
      this.post.render(this.camera, false);
      input.endFrame();
      return;
    }
    const paused = this.state === 'play' && !input.locked;
    this.audio.setPaused(paused);
    if (!paused) this.step(dt); else this.player.coinAim = this.player.fragAim = false;
    this.updateAtmosphere(dt);
    this.world.update(dt, this.camera.position, this.scene.fog.far);
    this.shadows(this.player.pos);
    const scoped = this.scope.active;
    if (scoped) this.scope.sync();
    if (!paused) this.view.update(dt, input);
    if (this.state !== 'menu') this.hud.update(dt);
    // down the sights our body is out of view, but it still casts its shadow
    const root = this.player.model.root, unseen = this.player.fp && !root.visible;
    if (unseen) { root.visible = true; this.camera.layers.disable(OWN); }
    const gun = !scoped && this.view.active && this.view.gun;
    if (gun) this.view.render();
    this.post.render(scoped ? this.scope.aimCamera() : this.camera, !!gun);
    if (unseen) { root.visible = false; this.camera.layers.enable(OWN); }
    input.endFrame();
  }

  // Point the sun's shadow at a place. It moves in whole shadow-map pixels, so still shadows never crawl.
  shadows(focus) {
    const dir = this.sunDir, sun = this.sun, pl = this.player;
    _sx.set(0, 1, 0).cross(dir).normalize(); _sy.crossVectors(dir, _sx);
    const px = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x, x = focus.dot(_sx), y = focus.dot(_sy);
    sun.target.position.copy(focus).addScaledVector(_sx, Math.round(x / px) * px - x).addScaledVector(_sy, Math.round(y / px) * px - y);
    sun.position.copy(sun.target.position).addScaledVector(dir, 150);
    // far tree shade: the ground looks up the sun's slant; it starts where the shadow map gives out
    const k = 1 / Math.max(dir.y, 0.2);
    CANOPY_U.slant.value.set(dir.x * k, dir.z * k); CANOPY_U.from.value = this.quality.shadowSpan * 0.42;
    CANOPY_U.day.value = Math.min(1, this.world.skyUniforms.uLight.value * this.sun.intensity / 2.2);
    const mine = (o) => o.layers.set(OWN), back = (o) => o.layers.set(0), ride = pl.riding && pl.ride ? pl.ride.mesh.root : null;
    pl.model.root.traverse(mine);
    if (this.ownRide && this.ownRide !== ride) this.ownRide.traverse(back);
    if (ride) ride.traverse(mine);
    this.ownRide = ride;
  }

  // Each biome has its own haze (misty swamp, bright desert...) that blends as you travel.
  updateAtmosphere(dt, menu = false) {
    const cam = this.camera.position;
    const k = dt > 0 ? 1 - Math.exp(-1.5 * dt) : 1;
    const local = this.world.fogAt(cam.x, cam.z, this._fogC || (this._fogC = new THREE.Color()));
    const high = menu ? 0.4 : 0;
    this.fogBase.lerp(this._fogC, k);
    this.fogNear = lerp(this.fogNear ?? local.near, lerp(local.near, 220, high), k);
    this.fogFar = lerp(this.fogFar ?? local.far, lerp(local.far, 900, high), k);
    const fog = this.scene.fog, vs = this.viewScale; // the view distance setting pulls the haze closer
    fog.color.copy(this.fogBase);
    if (this.tod && this.tod.fk) fog.color.lerp(this.todFog, this.tod.fk);
    const wx = this.wx;
    fog.near = this.fogNear * vs * vs; fog.far = this.fogFar * vs;
    // the weather's haze takes the light of the hour: grey cloud by day, but the same murk is near black
    // at night, never a pale wall on the horizon
    if (wx && wx.fk) {
      const lk = this.tod ? (this.tod.light ?? 1) : 1, wc = (this._wxc || (this._wxc = new THREE.Color())).copy(this.wxFog).multiplyScalar(lk);
      if (this.tod && this.tod.fk) wc.lerp(this.todFog, (1 - lk) * 0.85);
      fog.color.lerp(wc, wx.fk); fog.near *= wx.near; fog.far *= wx.far;
    }
    this.world.setSkyHorizon(fog.color);
    // the sun's glow in the haze, matched on the sky's horizon (none by night or under cloud)
    const light = this.world.skyUniforms.uLight.value, glow = 0.38 * Math.max(0, light - 0.2) * (1 - (wx ? wx.cover : 0) * 0.85);
    this.atmos.sync(fog, this.sunDir, this.sun.color, glow, this.world.heightAt(cam.x, cam.z));
    this.world.skyUniforms.sunCol.value.copy(this.sun.color); this.world.skyUniforms.glow.value = glow;
    this.weather.update(dt, cam, this.world.biomeAt(cam.x, cam.z), wx ? wx.rain : 0);
    // rain hiss (audio.setRain) is off for now: the white noise sounded bad
  }

  // advance the simulation (also used by automated tests)
  step(dt) {
    const input = this.input;
    {
      this.time += dt;
      if (this.cycle) {
        this.save.clock = (this.clock() + dt * 24 / (40 * 60)) % 24;
        if ((this.todT = (this.todT || 0) - dt) <= 0) { this.todT = 0.5; this.applyTod(todAt(this.save.clock), this.wx); }
      }
      this.player.update(dt, input);
      const bike = this.player.bike;
      if (bike && bike !== this.player.ride) bike.update(dt, null);
      this.campaign.update(dt);
      this.loot.update(dt, this.player.pos);
      updateRounds(this, dt);
      this.effects.eye = this.camera.position; this.effects.update(dt);
      this.audio.ambience(dt, this.player);
    }
  }


}

try {
  const t0 = performance.now();
  await new Game().boot();
  window.__bootMs = Math.round(performance.now() - t0);
} catch (e) {
  // Most likely WebGL is unavailable (disabled GPU acceleration, very old browser).
  console.error(e);
  document.getElementById('loading').remove();
  const m = document.getElementById('menu');
  m.classList.remove('hidden');
  m.innerHTML = `<div class="logo">REAPER</div><div class="tag" style="max-width:520px;text-align:center;margin-top:18px">
    The game could not start. It needs WebGPU or WebGL 2 — check that hardware acceleration is enabled in your browser settings, then reload.</div>`;
}
