// Special-forces kit: the recon drone, enemy marking, and the parts of the HUD
// that go with them (compass, markers, detection arcs, status strip).
import * as THREE from 'three';
import { seeThrough } from './physics.js';
import { axis, clamp, damp } from './util.js';
import { makeDrone } from './gear.js';
import { dress } from './surface.js';
import { TOUCH } from './touch.js'; import { padKeys } from './padkeys.js';
import { buzz } from './haptics.js';
import { fireWeapon } from './weapons.js';
import { BOOM, gridOf } from './airsupport.js';
import { Orbs } from './orbs.js';

// A gloved right hand held out flat, palm up: the launch pad and landing pad for the drone.
// The heel of the hand at the origin, fingers together along -z, the thumb out to the left.
function makePalm(glove) {
  const mat = new THREE.MeshLambertMaterial({ color: glove }), grp = new THREE.Group();
  const box = (w, h, l, x, y, z, ry = 0, rx = 0) => {
    const g = new THREE.BoxGeometry(w, h, l); const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); m.castShadow = true; grp.add(m);
  };
  box(0.084, 0.026, 0.092, 0, 0, -0.046); // palm
  box(0.07, 0.03, 0.03, 0, -0.002, -0.004); // heel of the hand
  for (let i = 0; i < 4; i++) {
    const x = -0.03 + i * 0.02, len = [0.07, 0.078, 0.074, 0.058][i];
    box(0.0185, 0.018, len, x, 0.002, -0.092 - len / 2 + 0.004, 0, 0.06); // straight, a slight lift at the tips
  }
  box(0.022, 0.02, 0.058, -0.052, 0.002, -0.05, 0.62, 0); // thumb, out to the side
  return grp;
}

const MARK_CONE = 0.07; // radians round the crosshair within which a man can be marked for the teammate
const MARK_MAX = 30, MARK_RANGE = 170; // tags drawn at once in the drone's feed, and how far off the camera still makes a man out (map marks are unlimited)
const DRONE = { hear: 7, hearT: 0.35, lose: 26, range: 140, speed: 13, boost: 21, brake: 7.5, hover: 1.4, emp: 10 }; // brake: m/s² coming home; hover: metres over the hand before the let-down; emp: metres off at which its pulse still stops a generator
const STRIDE = 3; // metres between the points its way home is measured at
const PX_PER_DEG = 2.4, COMPASS_W = 340;

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _f = new THREE.Vector3(), _v = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
// the launch, in seconds: out of the pouch, arms unfolded one by one, rotors up, tossed, climbing,
// and the view handed over to the drone's camera
const LAUNCH = { unfold: 0.4, spin: 1.0, toss: 1.15, release: 1.3, hover: 2.05, cam: 1.95, done: 2.6 };
const LOWER = 0.45, STOW = 0.95 + LOWER; // the caught drone brought down in front of him, then folded away
const REACH = 26; // metres off at which he puts his arm up for it
const ease = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _h = new THREE.Vector3(), _mx = new THREE.Matrix4();
// what the soldier's own controls read while their hands are on the drone's
const IDLE = { down: () => false, hit: () => false, mouse: { l: false, r: false }, mPressed: { l: false, r: false }, dx: 0, dy: 0, wheel: 0 };

const el = (cls, parent, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.appendChild(d); return d; };
const style = (e, k, v) => { const c = e._c || (e._c = {}); if (c[k] !== v) { c[k] = v; e.style[k] = v; } };
const html = (e, v) => { if (e._h !== v) { e._h = v; e.innerHTML = v; } };

// The hand put up to catch it, a right hand: bent well back at the wrist so the open palm faces the sky, the fingers reaching away in
// an easy curve and the thumb out to the side. The wrist at the origin, the forearm coming up along y, the fingers on the +x side.
function makeCatch(glove) {
  const g = new THREE.Group(), m = dress(new THREE.MeshLambertMaterial({ color: glove }), 'leather', { tile: 0.12 }), Y = new THREE.Vector3(0, 1, 0);
  const seg = (a, b, r) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length(), q = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), m); q.position.copy(A).addScaledVector(d, 0.5); q.quaternion.setFromUnitVectors(Y, d.divideScalar(l)); q.castShadow = true; hand.add(q); return q; };
  let hand = g; seg([0, -0.05, 0], [0, 0.004, 0], 0.031); // the cuff, over the wrist
  hand = new THREE.Group(); hand.rotation.z = -0.7; g.add(hand); // bent back at the wrist
  for (const z of [-0.027, -0.009, 0.009, 0.027]) seg([0.004, 0.02, z * 0.8], [0.043, 0.088, z], 0.0165); // the palm
  // the little finger first, the forefinger last, next to the thumb; spread a little, each joint bent a touch more than the last
  [[-0.032, 0.8], [-0.011, 1], [0.011, 1.08], [0.032, 0.98]].forEach(([z, k], i) => {
    const s = (i - 1.5) * 0.0022, P = [[0.044, 0.09, z], [0.044 + 0.017 * k, 0.09 + 0.039 * k, z + s], [0.044 + 0.024 * k, 0.09 + 0.07 * k, z + s * 1.7], [0.044 + 0.021 * k, 0.09 + 0.095 * k, z + s * 2.2]];
    for (let j = 0; j < 3; j++) seg(P[j], P[j + 1], 0.0122 - j * 0.001);
  });
  seg([0.002, 0.024, 0.016], [0.013, 0.05, 0.034], 0.0195); // the ball of the thumb, along the palm's edge
  seg([0.013, 0.05, 0.036], [0.021, 0.074, 0.066], 0.0145); seg([0.021, 0.074, 0.066], [0.024, 0.097, 0.088], 0.013);
  return g;
}

export class Recon {
  constructor(game) {
    this.g = game;
    this.marks = new Map(); // bot -> when it was marked; a mark lasts until the man is dead
    this.shots = new Map(); // bot -> { x, z, yaw, t }: where he last fired from, heard; shown a while (see heard)
    this.drone = { on: false, phase: 'off', t: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), from: new THREE.Vector3(), hover: new THREE.Vector3(), yaw: 0, pitch: 0, up: 0, cd: 0, scan: 0, spin: 0, spinV: 0 };
    this.camMix = 0; this.use = null; this.quad = null;
    this.claw = makeCatch('#80694a'); this.claw.visible = false; game.scene.add(this.claw); // (made now, so that it is on the graphics card before it is wanted)
    this.aimBot = null; this.aimT = 0; this.scanT = 0;

    const hud = document.getElementById('hud');
    this.compass = el('compass', hud);
    const strip = (this.strip = el('strip', this.compass));
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    let s = '';
    for (let a = -180; a <= 540; a += 5) {
      const h = ((a % 360) + 360) % 360, x = (a + 180) * PX_PER_DEG;
      if (h % 15 === 0) s += `<b class="${names[h] ? 'cd' : ''}" style="left:${x}px">${names[h] || h}</b>`;
      s += `<i class="${h % 15 === 0 ? 'big' : ''}" style="left:${x}px"></i>`;
    }
    strip.innerHTML = s;
    this.heading = el('heading', this.compass); // (only the small mark in the middle: no figure)
    this.pips = []; this.tags = []; this.arcs = [];
    for (let i = 0; i < MARK_MAX; i++) { this.pips.push(el('pip', this.compass)); this.tags.push(el('mark', hud, '<i></i><span></span>')); }
    this.ours = [0, 1, 2].map(() => el('mark ours', hud, '<i></i>'));
    // the drone feed picks out the generators of a base it is over (cut or shoot one: campaign.js)
    this.genTags = []; for (let i = 0; i < 12; i++) this.genTags.push(el('gentag', hud, '<b><svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg></b>'));
    this.ball = el('killball', hud, '<i></i>'); this.orbs = new Orbs(game, () => { const e = el('objorb', hud, '<i></i>'); hud.prepend(e); return e; });
    const ring = el('detect', hud);
    for (let i = 0; i < 4; i++) this.arcs.push(el('d', ring, '<u></u>'));
    this.kit = el('kit', hud);
    // the drone's camera feed: sensor read-outs round the edge, a reticle in the middle
    this.ui = el('droneui', hud, `<div class="scan"></div><i></i><i></i><i></i><i></i>
      <div class="ret"><s></s><s></s><s></s><s></s><u></u></div>
      <div class="tl"><span class="clock">00:00</span><br>EO &middot; WFOV &middot; 4K<br><span class="mode">MANUAL</span></div>
      <div class="tr"><span class="sig"><i></i><i></i><i></i><i></i></span></div>
      <div class="bot"><span class="grid"></span> &nbsp; HDG <span class="hdg"></span> &nbsp; RNG OP <span class="rng"></span> &nbsp; MARKED <span class="mk"></span></div>
      <p></p>`);
    const q = (s) => this.ui.querySelector(s);
    this.uiText = q('p'); this.uiOff = el('off', document.getElementById('lens'), '<span>LINK TERMINATED</span>');
    this.ux = { clock: q('.clock'), mode: q('.mode'), sig: [...q('.sig').children], grid: q('.grid'), hdg: q('.hdg'), rng: q('.rng'), mk: q('.mk') };
    this.tick = 0;
  }

  clearLine(from, bot) {
    // any part of him will do: behind a parapet or a sill there is only the head to see
    for (let k = 0; k < 3; k++) {
      if (k === 0) bot.chest(_f); else { bot.eye(_f); _f.y += k === 1 ? 0.08 : -0.22; }
      _d.copy(_f).sub(from);
      const l = _d.length();
      if (!this.g.physics.raycast(from, _d.divideScalar(l), l - (k ? 0.3 : 0.6), seeThrough)) return true;
    }
    return false;
  }

  // An enemy firing gives himself away: where the shots came from shows on the map, bright for a few
  // seconds and then fading, put right again with each shot. Heard out to 250 m (60 m suppressed).
  heard(bot) {
    const pl = this.g.player; if (!bot || !bot.alive || !pl.alive) return;
    const d = Math.hypot(bot.pos.x - pl.pos.x, bot.pos.z - pl.pos.z);
    if (d > (bot.suppressed ? 60 : 250)) return;
    let s = this.shots.get(bot); if (!s) this.shots.set(bot, (s = {}));
    s.x = bot.pos.x; s.z = bot.pos.z; s.yaw = bot.yaw; s.t = this.g.time;
  }
  mark(bot) {
    if (!bot || !bot.alive || this.marks.has(bot)) return;
    this.marks.set(bot, this.g.time); // for good: tracked on the map until he is dead
    // silent: tagging is done by eye and on the map, not announced
  }

  // Where on the screen a point is seen (in _v, as project gives it): through a magnifying eyepiece, where the eyepiece shows it.
  onScreen(p, cam) {
    const v = this.g.view, e = v.pipAt; this.mag = 1; _v.copy(p).project(cam); if (_v.z > 1) return false;
    if (e && this.g.time - e.t < 0.1 && this.g.player.fp) {
      const x = _v.x * v.pipZoom, y = _v.y * v.pipZoom, r = Math.hypot((x - e.x) * cam.aspect, y - e.y);
      if (r < e.r) { _v.x = x; _v.y = y; this.mag = v.pipZoom; } else if (Math.hypot((_v.x - e.x) * cam.aspect, _v.y - e.y) < e.r) return false;
    }
    return Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05;
  }
  // Who a mark would go to: pointing the gun his way is enough. The nearest man to the crosshair within some four degrees, and
  // still him for a moment after the sights have slipped off or he has gone behind a post.
  sighted(dt) {
    const g = this.g, t = g.time;
    if ((this.sightT = (this.sightT || 0) - dt) <= 0) {
      this.sightT = 0.1; const b = this.lookedAt(MARK_CONE, 450, true);
      if (b) { this.inSights = b; this.sightAt = t; }
    }
    const b = this.inSights; if (!b) return;
    b.chest(_o).sub(g.camera.position); g.camera.getWorldDirection(_v); // (let go once he is dead, long out of sight, marked, or well off to the side)
    if (!b.alive || t - this.sightAt > 0.7 || g.mate.marks.some((m) => m.b === b) || _o.dot(_v) / _o.length() < Math.cos(MARK_CONE * 1.8)) this.inSights = null;
  }
  // The visible enemy nearest the middle of the view, within `cone` radians.
  lookedAt(cone, range, free = false) { // free: not one who is marked for the teammate already
    const cam = this.g.camera;
    cam.getWorldDirection(_v);
    let best = null, bestA = cone;
    for (const b of this.g.bots) {
      if (!b.alive || b.mode !== 'ground' || (free && this.g.mate.marks.some((m) => m.b === b))) continue;
      b.chest(_o).sub(cam.position);
      const l = _o.length();
      if (l > range) continue;
      const c = _o.dot(_v) / l; b.eye(_o).sub(cam.position); // the nearer of his chest and his head to where he is looked at
      const a = Math.acos(clamp(Math.max(c, _o.dot(_v) / _o.length()), -1, 1)) - Math.min(0.1, 0.5 / l) + (free ? l * 0.00012 : 0); // (of two men near the crosshair, rather the closer)
      if (a < bestA && this.clearLine(cam.position, b)) { bestA = a; best = b; }
    }
    return best;
  }

  // Hands and eyes on the drone, from getting it out until it is back in its pouch: no weapon, no map, none of his own read-outs.
  get busy() { const pl = this.g.player; return this.drone.phase !== 'off' && pl.alive && pl.mode === 'ground' && !pl.riding && !pl.swimming; }

  // Returns the input the soldier should act on this frame.
  update(dt, input, pl) {
    this.dt = dt;
    const g = this.g, dr = this.drone;
    for (const b of this.marks.keys()) if (!b.alive || b.mode === 'off') this.marks.delete(b);

    if (dr.phase !== 'return' && this.fade > 0) this.fade = Math.max(0, this.fade - dt / 0.45); // the black lifts on the operator
    this.setFade(this.fade || 0);
    const ok = pl.alive && pl.mode === 'ground' && !pl.riding && !pl.swimming;
    if (dr.on && !ok) this.recall();
    if (!ok && (dr.phase === 'deploy' || dr.phase === 'stow')) this.putAway();
    if (!ok) return input;

    if (pl.chute) { if (dr.phase !== 'off') this.putAway(); } // (his hands are on the toggles, from the jump until he has landed)
    else if (input.hit('KeyN')) { if (dr.phase === 'fly') this.recall(); else if (dr.phase === 'off' && !pl.hostage) this.launch(pl); }
    // hands busy with the drone: standing still, getting it up or putting it away
    if (dr.phase === 'deploy') {
      dr.t += dt;
      if (g.time - pl.attackedAt < 0.3 && dr.t < LAUNCH.release) { this.putAway(); return input; } // shot at: forget it
      this.use = { kind: 'drone', stage: 'deploy', time: dr.t, t: Math.min(1, dr.t / LAUNCH.done) };
      this.camMix = ease((dr.t - LAUNCH.cam) / (LAUNCH.done - LAUNCH.cam));
      if (dr.t >= LAUNCH.done) this.takeOff(pl);
      return IDLE;
    }
    if (dr.phase === 'stow') {
      dr.t += dt;
      this.use = { kind: 'drone', stage: 'stow', time: dr.t, t: Math.min(1, dr.t / STOW) };
      if (dr.t >= STOW) this.putAway();
      return IDLE;
    }
    // flying home: still looking through its camera, hands on the controller, until it is back
    // Flying home: the operator stands still with the controller, looking through its camera until it is
    // close, then up from the screen to catch it, and only takes the rifle back once it is folded away.
    // Under fire the feed is dropped at once: the drone is left to put itself down and is lost.
    // Spotted while flying, or shot at: the feed is cut at once and the operator has his rifle back; the
    // drone is let go (a fresh one can go up straight away). A fight that was already on when it took off
    // doesn't count, only one that starts, or a round that comes his way.
    if (dr.phase === 'fly' || dr.phase === 'return') {
      const hot = this.combat(pl), cut = g.time - pl.attackedAt < 0.3 || (hot && !this.wasHot && !(g.time - this.boomAt < 45) && !g.air.active && !g.raid.active && !(g.mate && g.mate.amb)); // (nor one that the mortars or the men he called in, or his last drone going off, have stirred up)
      this.wasHot = hot;
      if (cut) { this.cutFeed(); return input; }
      if (this.overheard(dt)) return input;
    }
    if (dr.phase === 'return') {
      if (dr.home) { // an arm up for it, and his eyes on it all the way in
        dr.homeT += dt; const H = pl.eye(_o), x = dr.pos.x - H.x, y = dr.pos.y - H.y, z = dr.pos.z - H.z, h = Math.hypot(x, z), yaw = pl.bodyYaw + (pl.model.heal ? pl.model.heal.turn : 0);
        let off = Math.atan2(-x, -z) - yaw; off = Math.atan2(Math.sin(off), Math.cos(off));
        this.use = { kind: 'drone', stage: 'catch', time: dr.homeT, t: 0, up: clamp(Math.atan2(y, Math.max(h, 0.3)), -0.2, 0.95), side: clamp(off, -1.05, 1.05) * clamp(h / 1.2, 0, 1) };
      } else this.use = null;
      return IDLE;
    }
    // no marking by hand: an enemy held in the crosshair a moment is marked on the map for good (sooner
    // through the sights), as is everyone the drone's camera picks out (see fly)
    this.scanT -= dt;
    if (!dr.on && this.scanT <= 0) {
      this.scanT = 0.15;
      const b = this.lookedAt(pl.fp ? 0.03 : 0.035, 220);
      this.aimT = b && b === this.aimBot ? this.aimT + 0.15 : 0; this.aimBot = b;
      if (b && this.aimT >= (pl.fp ? 0.3 : 0.6)) this.mark(b);
    }
    // MARK: the man under the sights is the teammate's (mate.js). Marked, the same button is the word to shoot, sights up or down
    const mt = g.mate, sees = !!(mt && pl.fp && !dr.on && !mt.amb && (mt.on || g.k9 && g.k9.on)), can = sees && mt.on; // (the dog can be sent with Reaper 2 away or down)
    if (!sees) this.inSights = null; else this.sighted(dt);
    // DOG: he is sent at the man under the sights, and called back with the same button (k9.js). By hand (G) only where there is nobody in reach to grab
    const k9 = g.k9; if (k9 && !dr.on) { const near = !pl.box.on && !pl.drag && !pl.hostage && input.hit('KeyG') && !pl.takedownTarget() && (k9.busy || pl.fp); if (near) input.pressed.delete('KeyG'); const bite = !near && !k9.busy && !pl.box.on && !pl.drag && !pl.hostage && pl.fp && input.hit('MouseMiddle') && !pl.takedownTarget() && !!this.inSights; if (bite) input.pressed.delete('MouseMiddle'); if (input.hit('K9') || input.hit('K9KILL') || near || bite) k9.send(this.inSights || (pl.fp ? this.lookedAt(MARK_CONE * 1.5, 450) : null), bite || input.hit('K9KILL')); }
    // (AMBUSH is parked: nothing sends him off any more, see ambush.js. Were he out there, this is the word, and the way back)
    if (mt && mt.amb) { if (input.hit('KeyT')) mt.amb.execute(); else if (input.hit('KeyY')) { g.audio.click(); mt.regroup('Copy. Coming back to you.'); } }
    else if (mt && mt.on && !dr.on && mt.held) { if (input.hit('KeyT')) mt.execute(); else if (input.hit('KeyY')) mt.clearMark(); }
    else if (can && input.hit('KeyT') && !mt.mark(this.inSights || this.lookedAt(MARK_CONE * 1.5, 450))) g.hud.toast('No target in your sights', 1.4);
    if (!dr.on) return input;
    this.fly(dt, input, pl);
    return IDLE;
  }

  // ---- drone ----
  launch(pl) {
    const dr = this.drone, g = this.g;
    if (!this.quad) { this.quad = makeDrone(); g.scene.add(this.quad.group); }
    dr.phase = 'deploy'; dr.t = 0; dr.spin = 0; dr.spinV = 0; dr.launched = false;
    dr.yaw = pl.yaw; dr.pitch = -0.15; dr.vel.set(0, 0, 0);
    pl.adsT = 0; pl.coinAim = pl.fragAim = false;
  }
  // the view has gone over to the drone: the operator's hands are on the controller now
  takeOff(pl) {
    const dr = this.drone;
    dr.phase = 'fly'; dr.on = true; this.boomK = 0; dr.up = this.g.time; this.camMix = 1; this.use = null; this.wasHot = this.combat(pl);
    dr.pitch = -0.2;
  }
  recall() {
    const dr = this.drone;
    if (!dr.on) return;
    if (this.g.world.below(dr.pos) || this.g.physics.raycast(dr.pos, UP, 30, (c) => c.kind === 'tree')) { dr.on = false; dr.phase = 'stow'; dr.t = 0; this.camMix = 0; this.fade = 1; this.use = null; return; } // (with a roof over it, no flight home over the tops of things: a blink of black and he has it in his hand)
    dr.on = false; dr.phase = 'return'; dr.t = 0; dr.home = false; dr.homeT = 0; dr.abort = false; dr.land = false; dr.way = null; dr.high = false; dr.roof = null;
  }
  // The way home from where it hangs: how high it has to be at every STRIDE metres from the hand to clear the ground, the roofs and the treetops
  // that lie from there on, a few metres to either side as well. way[i]: from i strides out all the way in.
  wayHome(hand) {
    const g = this.g, W = g.world, a = this.drone.pos, dx = a.x - hand.x, dz = a.z - hand.z, L = Math.hypot(dx, dz), ux = L > 0.01 ? dx / L : 1, uz = L > 0.01 ? dz / L : 0, n = Math.ceil(L / STRIDE) + 1, way = new Float32Array(n + 1).fill(-1e9), sky = Math.max(a.y, hand.y) + 150;
    for (let i = 1; i <= n; i++) for (const w of [-2.5, 0, 2.5]) {
      const x = hand.x + ux * i * STRIDE - uz * w, z = hand.z + uz * i * STRIDE + ux * w; way[i] = Math.max(way[i], W.topAt(x, z) + 4);
      _f.set(x, sky, z); const hit = g.physics.raycast(_f, _d.set(0, -1, 0), 400, null, false); if (hit) way[i] = Math.max(way[i], sky - hit.t + 2.5);
    }
    for (const t of W.trees) {
      const x = t.x - hand.x, z = t.z - hand.z, along = x * ux + z * uz; if (along < 1.5 || along > L + 3 || Math.abs(x * uz - z * ux) > 3.5) continue;
      const i = Math.min(n, Math.round(along / STRIDE)), top = t.y + (t.type === 'pine' ? 9.2 : 7.5) * (t.s || 1) + 1.5; for (let k = Math.max(1, i - 1); k <= Math.min(n, i + 1); k++) way[k] = Math.max(way[k], top);
    }
    for (let i = 1; i <= n; i++) way[i] = Math.max(way[i], way[i - 1]); return way;
  }
  // is a fight on round the operator: a group near him that has gone to combat
  combat(pl) {
    for (const gr of this.g.campaign.groups || []) {
      if (gr.state < 3) continue;
      const m = gr.members.find((s) => s.alive);
      if (m && Math.hypot(m.pos.x - pl.pos.x, m.pos.z - pl.pos.z) < 220) return true;
    }
    return false;
  }
  // Flown right up to a soldier, the drone is heard. The nearest man looks round for it, swings to face it, gets his
  // rifle up and on it, and brings it down with one round (soldier.js watchSky). Pulled away in time, it is lost to him.
  // The feed dies with it; another can go up straight away.
  overheard(dt) {
    const g = this.g, dr = this.drone, on = this.hunter;
    if (on) {
      const s = on.sky;
      if (!s || !on.alive) { this.hunter = null; this.hearT = 0; return false; }
      if (!s.fire) return false;
      this.hunter = null; this.hearT = 0; this.shotDown(on); return true;
    }
    let who = null, best = DRONE.hear;
    for (const b of g.bots) {
      if (!b.alive || b.mode !== 'ground' || !b.canLookUp) continue;
      const d = Math.hypot(b.pos.x - dr.pos.x, b.pos.y + 1.5 - dr.pos.y, b.pos.z - dr.pos.z);
      if (d < best) { best = d; who = b; }
    }
    this.hearT = who ? (this.hearT || 0) + dt : 0;
    if (!who || this.hearT < DRONE.hearT) return false;
    this.hunter = who; who.watchSky(dr.pos, DRONE.lose);
    return false;
  }
  shotDown(who) {
    const g = this.g, dr = this.drone, at = dr.pos.clone(), o = new THREE.Vector3();
    who.muzzle(o); fireWeapon(g, who, o, at.clone().sub(o).normalize(), who.weapon, {}); who.recoil = 0.08; who.weapon.mag = Math.max(0, who.weapon.mag - 1);
    g.effects.burst(at, new THREE.Vector3(0, 1, 0), 0xffc060, 14, 6);
    g.effects.burst(at, new THREE.Vector3(0, 1, 0), 0x2a2b2c, 10, 3);
    this.putAway(); this.fade = 0.55;
    g.hud.toast('Drone shot down');
  }
  // Flown into something and set off: a charge bigger than C4, wherever it is, and all that a charge does (charges.js). The next one can go up straight away.
  explode() {
    const g = this.g, at = this.drone.pos.clone(); buzz(60);
    this.boomAt = g.time; this.putAway(); this.fade = 0.55; g.campaign.c4.blow({ pos: at, n: UP, host: null }, { radius: 12, power: 360 }); g.wreckage.pit(at, 0.85, 3, true);
  }
  // The generator its pulse would reach from here: the nearest that still stands
  get empAt() {
    const p = this.drone.pos; let best = null, bd = DRONE.emp;
    for (const gn of this.g.world.gens || []) { if (gn.dead) continue; const d = Math.hypot(gn.x - p.x, gn.y + 1 - p.y, gn.z - p.z); if (d < bd) { bd = d; best = gn; } }
    return best;
  }
  // A pulse that stops it without a scratch: the base goes dark as if someone had thrown the switch, and as after that, a man may come to start it again.
  emp() {
    const g = this.g, gn = this.empAt; if (!gn) { g.hud.toast('EMP: fly closer to a generator', 1.8); return; }
    if (gn.poi.power === false) { g.hud.toast('The power is out already', 1.8); return; }
    const at = new THREE.Vector3(gn.x, gn.y + 1.2, gn.z); buzz([20, 40, 40]);
    g.effects.burst(at, UP, 0x9fd8ff, 26, 7); g.effects.burst(this.drone.pos.clone(), UP, 0x9fd8ff, 10, 4); g.campaign.cutPower(gn);
  }
  // the feed dropped: a blink of black, the view back on the operator, the drone gone
  cutFeed() {
    this.putAway(); this.fade = 0.55;
    this.g.hud.toast('Drone feed cut');
  }
  // its operator is dead: a blink of black, and the view is on him
  lose() { this.putAway(); this.fade = 0.55; }
  // into the pouch, or gone for good if its operator could not catch it
  putAway() {
    const dr = this.drone;
    if (this.hunter) { if (this.hunter.sky && !this.hunter.sky.fire) this.hunter.sky = null; this.hunter = null; } this.hearT = 0;
    dr.phase = 'off'; dr.on = false; this.boomK = 0; this.use = null; this.camMix = 0; this.openHand(this.g.player, false);
    if (this.quad) this.quad.group.visible = false;
  }
  // Where the drone is drawn, once the operator's hands have been posed for the frame.
  pose(pl, dt) {
    const dr = this.drone, g = this.g, kit = this.quad;
    const palm = (dr.phase === 'deploy' && dr.t < LAUNCH.release + 0.12) || dr.phase === 'stow' || (dr.phase === 'return' && dr.home);
    this.openHand(pl, palm && pl.alive && !pl.riding, (dr.phase === 'return' && dr.home) || (dr.phase === 'stow' && dr.t < LOWER));
    if (!kit || dr.phase === 'off') { g.audio.setDrone(null, 0); return; }
    const m = kit.group, hand = this.palmOn ? _h.copy(this.palmTop) : pl.model.handR.getWorldPosition(_h);
    if (!this.palmOn) hand.y += 0.045;
    const bodyQ = pl.model.root.getWorldQuaternion(_q);
    let open = 1, spinUp = true;
    if (dr.phase === 'deploy') {
      const t = dr.t;
      open = clamp((t - LAUNCH.unfold) / 0.7, 0, 1); spinUp = t > LAUNCH.spin;
      if (t < LAUNCH.release) { m.position.copy(hand); m.quaternion.copy(bodyQ); dr.from.copy(hand); }
      else {
        if (!dr.launched) { // tossed: it climbs to a hover over the operator's head, unless a ceiling is in the way
          dr.launched = true; this.g.audio.drone(true);
          const fx = -Math.sin(pl.bodyYaw), fz = -Math.cos(pl.bodyYaw);
          dr.hover.set(pl.pos.x + fx * 1.2, pl.pos.y + 3.6, pl.pos.z + fz * 1.2);
          const roof = g.physics.raycast(dr.from, UP, 3, null, false);
          if (roof) dr.hover.y = Math.min(dr.hover.y, dr.from.y + roof.t - 0.5);
        }
        const e = ease((t - LAUNCH.release) / (LAUNCH.hover - LAUNCH.release));
        m.position.lerpVectors(dr.from, dr.hover, e); m.position.y += Math.sin(e * Math.PI) * 0.35 + Math.sin(t * 7) * 0.02 * e;
        _e.set(-0.25 * Math.sin(e * Math.PI), pl.bodyYaw, 0, 'YXZ'); m.quaternion.setFromEuler(_e);
      }
      dr.pos.copy(m.position); dr.yaw = pl.bodyYaw;
    } else if (dr.phase === 'fly' || dr.phase === 'return') {
      if (dr.phase === 'return') {
        // autopilot: home at full tilt, high enough to clear things, braking hard well before it gets
        // there so it comes to a hover over the operator's head; then it lets itself down slowly,
        // straight into the raised hand, the way a real one is caught
        dr.t += dt;
        const hx = hand.x - dr.pos.x, hz = hand.z - dr.pos.z, h = Math.hypot(hx, hz), d = dr.pos.distanceTo(hand);
        if (dr.land && h > 1.4) dr.land = false; // the operator stepped off: line up over him again
        if (dr.high && h < 4 && dr.pos.y > hand.y + 1 && (dr.roof ??= !!g.physics.raycast(_f.copy(hand), UP, 25, (c) => c.kind === 'tree'))) { dr.phase = 'stow'; dr.t = 0; this.camMix = 0; this.fade = 1; } // (he stands under a roof: not down through it, but a blink of black and he has it)
        if (!dr.land) {
          if (!dr.way && Math.hypot(dr.vel.x, dr.vel.z) < 1.5) dr.way = this.wayHome(hand); // it stops, takes its bearings, goes up to clear all that is on the way, and only then heads home
          const over = dr.way ? dr.way[Math.min(dr.way.length - 1, Math.ceil(h / STRIDE))] : -1e9; if (dr.way && dr.pos.y > over - 0.6) dr.high = true;
          const cruise = h > 14, sp = DRONE.boost * 2.3; // home flat out
          // full speed far out, fading off as it closes: a constant deceleration down to a walking pace overhead
          const spH = Math.min(sp, 1.0 + Math.sqrt(2 * DRONE.brake * 2.4 * h)) * (dr.high ? clamp(1 - (over - 1.5 - dr.pos.y) / 2, 0, 1) : 0);
          const ground = g.world.topAt(dr.pos.x, dr.pos.z);
          const want = cruise ? Math.max(dr.pos.y, ground + 3, hand.y + 2.5, over) : Math.max(over, hand.y + DRONE.hover + Math.min(1.6, h * 0.2));
          const fall = cruise ? 7 : 16; // it comes down as it closes in, at a drone's normal rate
          _d.set(h > 0.01 ? hx / h * spH : 0, clamp((want - dr.pos.y) * 1.8 + (dr.high ? 0 : 2), -fall, 15), h > 0.01 ? hz / h * spH : 0);
          if (dr.high && cruise && g.physics.raycast(dr.pos, _f.set(hx / h, 0, hz / h), 4)) _d.set(0, 8, 0); // climb over whatever is in the way
          const r = !dr.high ? 7 : cruise ? 3.5 : 6; // it answers the brakes more sharply close in
          dr.vel.x = damp(dr.vel.x, _d.x, r, dt); dr.vel.z = damp(dr.vel.z, _d.z, r, dt); dr.vel.y = damp(dr.vel.y, _d.y, 3, dt);
          if (h < 0.6 && Math.hypot(dr.vel.x, dr.vel.z) < 3.2) dr.land = true; // over the hand and nearly stopped
        } else {
          // the let-down: held over the hand, coming down at full speed and braking at a steady
          // 2.2 m/s² so only about the last second is slow, gentle enough for the fingers to close on it
          const above = dr.pos.y - hand.y, over = clamp((0.7 - h) / 0.4, 0, 1);
          const vy = above > 0 ? -Math.min(16, 0.22 + Math.sqrt(9 * Math.max(0, above - 0.02))) * over : 0;
          const cap = 1.6;
          dr.vel.x = damp(dr.vel.x, clamp(hx * 4, -cap, cap), 7, dt);
          dr.vel.z = damp(dr.vel.z, clamp(hz * 4, -cap, cap), 7, dt);
          dr.vel.y = damp(dr.vel.y, vy, 9, dt);
        }
        dr.pos.addScaledVector(dr.vel, dt);
        if (!dr.land && h > 1.5) { const least = g.world.topAt(dr.pos.x, dr.pos.z) + 1.2; if (dr.pos.y < least) { dr.pos.y = least; dr.vel.y = Math.max(0, dr.vel.y); } } // never into the hillside, whatever happens
        if (dr.land && dr.pos.y < hand.y) { dr.pos.y = hand.y; dr.vel.y = Math.max(0, dr.vel.y); } // never through the palm
        // the feed goes dark over the last two metres, so the last thing seen is not a palm filling the screen
        this.fade = dr.land && !dr.abort ? clamp(1 - (dr.pos.y - hand.y - 0.3) / 1.9, 0, 1) : Math.max(0, (this.fade || 0) - dt * 3);
        if (h > 1.5) dr.yaw = dr.yaw + Math.atan2(Math.sin(Math.atan2(-hx, -hz) - dr.yaw), Math.cos(Math.atan2(-hx, -hz) - dr.yaw)) * (1 - Math.exp(-dt * 3));
        // close in, the camera tips down to keep the operator in view, until it looks straight down on him
        const lookDown = clamp(Math.atan2(hand.y - dr.pos.y, Math.max(h, 0.01)), -1.5, -0.18);
        dr.pitch = damp(dr.pitch, h < 14 || dr.land ? lookDown : -0.18, 3, dt);
        if (dr.high && h < REACH && !dr.home) { dr.home = true; dr.homeT = 0; } // on its way in: the operator puts his arm up for it
        const caught = dr.land && h < 0.25 && dr.pos.y - hand.y < 0.09;
        if (caught || dr.t > 40) {
          if (pl.alive && pl.mode === 'ground' && !pl.riding && d < 0.6) { dr.phase = 'stow'; dr.t = 0; this.camMix = 0; this.fade = 1; } // caught: back behind the operator, under the black
          else { this.putAway(); return; }
        }
      }
      const side = dr.vel.x * Math.cos(dr.yaw) - dr.vel.z * Math.sin(dr.yaw), fwd = -dr.vel.x * Math.sin(dr.yaw) - dr.vel.z * Math.cos(dr.yaw);
      m.position.copy(dr.pos);
      _e.set(clamp(-fwd * 0.03, -0.35, 0.35), dr.yaw, clamp(-side * 0.03, -0.35, 0.35), 'YXZ'); m.quaternion.setFromEuler(_e);
    }
    if (dr.phase === 'stow') {
      const t = Math.max(0, dr.t - LOWER);
      open = 1 - clamp((t - 0.25) / 0.55, 0, 1); spinUp = t < 0.15;
      m.position.copy(hand); m.quaternion.copy(bodyQ);
      if (t > 0.86) { m.visible = false; return; }
    }
    dr.spinV = damp(dr.spinV, spinUp ? 70 : 0, spinUp ? 3 : 5, dt);
    dr.spin += dr.spinV * dt;
    if (spinUp && !dr.whir) { dr.whir = true; g.audio.droneUp(m.position); }
    if (!spinUp) dr.whir = false;
    g.audio.setDrone(m.position, dr.spinV / 70, dr.vel ? Math.hypot(dr.vel.x, dr.vel.y, dr.vel.z) : 0, this.camMix > 0.8);
    kit.set(open, dr.spin, dr.spinV > 30);
    m.visible = this.camMix < 0.8; // the camera is inside it
  }
  // The right hand opens flat, palm up, for the drone to sit on; the fist goes away while it does.
  // up: raised to catch it instead (makeCatch), on the end of the forearm whichever way that points.
  openHand(pl, on, up = false) {
    const M = pl.model;
    if (M.fist && on) M.fist.scale.setScalar(0.001); // (otherwise putHands has seen to it: shown again here, it came through a hand that was laid open)
    if (this.claw) this.claw.visible = on && up; if (this.palm) this.palm.visible = false;
    if (!on) { this.palmOn = false; return; }
    if (up) {
      this.palmTop = this.palmTop || new THREE.Vector3();
      const w = M.ha[1].getWorldPosition(_v), y = _d.copy(w).sub(M.el[1].getWorldPosition(_o)).normalize(), a = pl.model.root.rotation.y, c = Math.cos(a), n = Math.sin(a);
      const low = M.proneT > 0 ? M.flatK || 0 : 0, R = 0.8 - 0.55 * low, B = 0.6 - 1.55 * low, x = _f.set(c * R + n * B, 0, -n * R + c * B); x.addScaledVector(y, -x.dot(y)).normalize(); // standing, the fingers out to his right and back; lying down, ahead of him, the thumb on the outside
      this.claw.visible = true; this.claw.position.copy(w); this.claw.quaternion.setFromRotationMatrix(_mx.makeBasis(x, y, _o.crossVectors(x, y)));
      this.palmOn = true; this.palmTop.copy(w).addScaledVector(y, 0.06).addScaledVector(x, 0.066); // on the open palm
      return;
    }
    if (!this.palm) { this.palm = makePalm('#8a7c5c'); this.g.scene.add(this.palm); this.palmTop = this.palmTop || new THREE.Vector3(); }
    const wrist = M.ha[1].getWorldPosition(_v), grip = M.handR.getWorldPosition(_o);
    let dx = grip.x - wrist.x, dz = grip.z - wrist.z, l = Math.hypot(dx, dz);
    if (l < 0.02) { dx = -Math.sin(pl.bodyYaw); dz = -Math.cos(pl.bodyYaw); l = 1; }
    dx /= l; dz /= l;
    this.palm.visible = true;
    this.palm.position.copy(wrist);
    this.palm.rotation.set(0, Math.atan2(-dx, -dz), 0);
    this.palmOn = true;
    // where the drone's feet go: the middle of the palm, on top
    this.palmTop.set(wrist.x + dx * 0.07, wrist.y + 0.032, wrist.z + dz * 0.07);
  }
  setFade(k) {
    if (!this.fadeEl) { if (k <= 0) return; const e = (this.fadeEl = document.createElement('div')); e.style.cssText = 'position:fixed;inset:0;background:#000;pointer-events:none;z-index:4;opacity:0'; document.body.appendChild(e); }
    if (this.fadeK !== k) { this.fadeK = k; this.fadeEl.style.opacity = k.toFixed(3); }
  }
  // part way between the operator's view and the drone's own camera
  blendCamera(cam) {
    const dr = this.drone, e = this.camMix;
    _e.set(dr.pitch, dr.yaw, 0, 'YXZ'); _q.setFromEuler(_e);
    cam.position.lerp(dr.pos, e);
    cam.quaternion.slerp(_q, e);
  }
  fly(dt, input, pl) {
    const g = this.g, dr = this.drone;
    if (g.time - pl.attackedAt < 0.3) { this.recall(); return; }
    const sens = 0.0022 * pl.sens;
    dr.yaw -= input.dx * sens;
    dr.pitch = clamp(dr.pitch - input.dy * sens, -1.4, 0.6);
    const f = axis(input, 'KeyW', 'KeyS'), s = axis(input, 'KeyD', 'KeyA'), push = Math.min(1, Math.hypot(f, s));
    const u = (input.down('Space') ? 1 : 0) - (input.down('KeyC') || input.down('ControlLeft') ? 1 : 0);
    const sp = (this.fast = input.down('ShiftLeft')) ? DRONE.boost : DRONE.speed, n = f || s ? sp * push / Math.hypot(f, s) : 0;
    const sn = Math.sin(dr.yaw), cs = Math.cos(dr.yaw);
    dr.vel.x = damp(dr.vel.x, (-sn * f + cs * s) * n, 3.5, dt);
    dr.vel.z = damp(dr.vel.z, (-cs * f - sn * s) * n, 3.5, dt);
    dr.vel.y = damp(dr.vel.y, u * 8, 4, dt);
    // stop short of anything solid, and at the end of the radio link
    const step = dr.vel.length();
    if (step > 0.05) {
      _d.copy(dr.vel).divideScalar(step);
      const hit = g.physics.raycast(dr.pos, _d, step * dt + 0.6);
      if (hit) dr.vel.set(0, 0, 0);
      dr.pos.addScaledVector(dr.vel, dt);
    }
    dr.pos.y = clamp(dr.pos.y, (g.world.below(dr.pos) ? g.world.heightAt(dr.pos.x, dr.pos.z) : g.world.topAt(dr.pos.x, dr.pos.z)) + 1.2, pl.pos.y + 70); // (in the station under the sea it is the sea that is over it)
    const rx = dr.pos.x - pl.pos.x, rz = dr.pos.z - pl.pos.z, r = Math.hypot(rx, rz);
    if (r > DRONE.range) { dr.pos.x = pl.pos.x + rx / r * DRONE.range; dr.pos.z = pl.pos.z + rz / r * DRONE.range; }
    if (input.hit('KeyX')) { this.boomK = 1e-6; buzz(12); } else if (!input.down('KeyX')) this.boomK = 0;
    if (this.boomK > 0 && (this.boomK += dt) >= BOOM) { this.explode(); return; }
    if (input.hit('KeyE')) this.emp();
    const at = g.air.state === 'ready' || g.raid.state === 'ready' ? g.air.point(dr) : null; g.air.aim(dt, input, at); g.raid.aim(dt, input, at); // (from where it is now, or the ring trails behind the crosshair)
    // everyone the camera picks out, well into the picture and in the open, is boxed and marked
    dr.scan -= dt;
    if (dr.scan <= 0) {
      dr.scan = 0.2;
      _v.set(-sn * Math.cos(dr.pitch), Math.sin(dr.pitch), -cs * Math.cos(dr.pitch));
      const ahead = _v.clone();
      for (const b of g.bots) {
        if (!b.alive || b.mode !== 'ground' || this.marks.has(b)) continue;
        b.chest(_o).sub(dr.pos);
        const l = _o.length();
        if (l < 150 && _o.dot(ahead) / l > 0.88 && this.clearLine(dr.pos, b)) this.mark(b);
      }
    }
  }
  placeCamera(cam, dt) {
    const dr = this.drone;
    cam.position.copy(dr.pos);
    cam.rotation.set(dr.pitch, dr.yaw, 0, 'YXZ');
    // bank into sideways movement
    const side = dr.vel.x * Math.cos(dr.yaw) - dr.vel.z * Math.sin(dr.yaw);
    cam.rotateZ(clamp(-side * 0.008, -0.15, 0.15));
    const fov = 72;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = damp(cam.fov, fov, 10, dt); cam.updateProjectionMatrix(); }
  }

  // ---- HUD ----
  hud(cam) {
    const g = this.g, pl = g.player, dr = this.drone, W = innerWidth, H = innerHeight;
    const yaw = dr.on ? dr.yaw : pl.yaw, eye = dr.on ? dr.pos : pl.pos;
    const show = pl.alive && g.state !== 'over';
    style(this.compass, 'display', show ? 'block' : 'none');
    if (show) {
      const deg = (((-yaw * 180 / Math.PI) % 360) + 360) % 360;
      style(this.strip, 'transform', `translate3d(${(COMPASS_W / 2 - (deg + 180) * PX_PER_DEG).toFixed(1)}px,0,0)`);
      }

    // marked enemies: nothing floats over them to the naked eye; they are on the map, and the
    // drone's own camera boxes them in its feed
    let i = 0;
    // only those in the picture and near enough for its camera to pick out, nearest first, so none on
    // screen is ever left without its box
    const seen = [];
    if (show && dr.on) for (const b of this.marks.keys()) {
      if (!b.alive || b.mode === 'off') continue;
      const d = Math.hypot(b.pos.x - cam.position.x, b.pos.y - cam.position.y, b.pos.z - cam.position.z);
      if (d > MARK_RANGE) continue;
      _v.set(b.pos.x, b.pos.y + 1, b.pos.z).project(cam);
      if (_v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05) seen.push([d, b]);
    }
    seen.sort((a, b) => a[0] - b[0]);
    for (const [, b] of seen) {
      if (i >= MARK_MAX) break;
      const tag = this.tags[i], pip = this.pips[i]; i++;
      const dx = b.pos.x - eye.x, dz = b.pos.z - eye.z, dist = Math.round(Math.hypot(dx, dz));
      let off = (Math.atan2(dx, -dz) + yaw) * 180 / Math.PI; off = ((off + 540) % 360 + 360) % 360 - 180;
      style(pip, 'display', 'none');
      style(pip, 'transform', `translate3d(${(COMPASS_W / 2 + off * PX_PER_DEG).toFixed(0)}px,0,0)`);
      _v.set(b.pos.x, b.pos.y + (b.crouch ? 0.7 : 1.0), b.pos.z).project(cam);
      const vis = _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05;
      style(tag, 'display', vis ? 'block' : 'none');
      if (vis) {
        const far = Math.hypot(b.pos.x - cam.position.x, b.pos.y - cam.position.y, b.pos.z - cam.position.z), sc = clamp(H * (b.crouch ? 1.3 : 1.8) / (far * 2 * Math.tan(cam.fov * Math.PI / 360)) / 44, 0.6, 3);
        style(tag, 'transform', `translate3d(${((_v.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-_v.y * 0.5 + 0.5) * H).toFixed(1)}px,0) scale(${sc.toFixed(2)})`);
      }
    }
    for (; i < MARK_MAX; i++) { style(this.tags[i], 'display', 'none'); style(this.pips[i], 'display', 'none'); }

    // generators: those of the base the drone is over (or close to), wherever they are in the picture
    let gi = 0;
    if (show && dr.on) for (const gn of g.world.gens || []) {
      if (gi >= this.genTags.length) break;
      if (gn.dead) continue;
      const p = gn.poi; if (Math.hypot(p.x - dr.pos.x, p.z - dr.pos.z) > p.half + 50) continue;
      _v.set(gn.x, gn.y + 1.6, gn.z).project(cam);
      if (!(_v.z < 1 && Math.abs(_v.x) < 1.02 && Math.abs(_v.y) < 1.02)) continue;
      const tg = this.genTags[gi++], off = p.power === false;
      style(tg, 'display', 'block'); tg.classList.toggle('off', off);
      style(tg, 'transform', `translate3d(${((_v.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-_v.y * 0.5 + 0.5) * H).toFixed(1)}px,0)`);
    }
    for (; gi < this.genTags.length; gi++) style(this.genTags[gi], 'display', 'none');

    // BANDIT's men on their way in or at it (raid.js): boxed as the enemy is, in green, so nobody takes them for him
    { const L = show && dr.on && g.raid ? g.raid.men : []; this.ours.forEach((tag, k) => { const b = L[k]; let vis = !!b && b.on; if (vis) { _v.set(b.pos.x, b.pos.y + 1, b.pos.z).project(cam); vis = _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05; } style(tag, 'display', vis ? 'block' : 'none'); if (!vis) return; const sc = clamp(H * 1.8 / (b.pos.distanceTo(cam.position) * 2 * Math.tan(cam.fov * Math.PI / 360)) / 44, 0.6, 3); style(tag, 'transform', `translate3d(${((_v.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-_v.y * 0.5 + 0.5) * H).toFixed(1)}px,0) scale(${sc.toFixed(2)})`); }); }

    // the man marked for the teammate: a small red sphere over his head
    { const m = show && g.mate && g.mate.held, vis = !!m && (m.b.eye(_o), _o.y += 0.42, this.onScreen(_o, cam)); style(this.ball, 'display', vis ? 'block' : 'none');
      if (vis) { // as big as a thing of 20 cm would look there: small on a man far off, never quite gone
        const px = clamp(H * 0.2 * this.mag / (2 * _o.distanceTo(cam.position) * Math.tan(cam.fov * Math.PI / 360)), 3.5, 13);
        style(this.ball, 'transform', `translate3d(${((_v.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-_v.y * 0.5 + 0.5) * H).toFixed(1)}px,0) scale(${(px / 12).toFixed(2)})`);
      } }

    // an orange orb on what there is to be done
    this.orbs.update(this.dt || 1 / 60, cam, show && !dr.on && g.state === 'play', (p) => this.onScreen(p, cam) && { x: (_v.x * 0.5 + 0.5) * W, y: (-_v.y * 0.5 + 0.5) * H, mag: this.mag }, style);

    // no detection meters: whether they have seen you is for your eyes and ears to judge
    let n = 0;
    if (false) for (const b of g.bots) {
      if (n >= this.arcs.length) break;
      if (!b.alive || b.lag === undefined || !(b.aware > 0.05) || (b.aware >= 1 && !(b.visible && b.target === pl))) continue;
      const a = this.arcs[n++], spotted = b.aware >= 1;
      const ang = Math.atan2(b.pos.x - pl.pos.x, -(b.pos.z - pl.pos.z)) + yaw;
      style(a, 'transform', `rotate(${ang.toFixed(2)}rad)`);
      style(a, 'opacity', spotted ? '1' : (0.25 + b.aware * 0.75).toFixed(2));
      a.classList.toggle('hot', spotted);
      style(a.firstChild, 'transform', `translateX(-50%) scaleX(${clamp(b.aware, 0.15, 1).toFixed(2)})`);
    }
    for (; n < this.arcs.length; n++) style(this.arcs[n], 'opacity', '0');

    // status strip and drone overlay, a few times a second
    const feed = dr.on || ((dr.phase === 'return' || dr.phase === 'stow') && this.camMix > 0.9);
    // caught: the picture dies while it is folded and stowed, and only then is the operator back
    { const k = feed && dr.phase === 'stow' ? clamp(dr.t / 0.15, 0, 1) : 0; style(this.uiOff, 'opacity', k.toFixed(2)); style(this.ui, 'opacity', (1 - k).toFixed(2)); }
    style(this.ui, 'display', feed ? 'block' : 'none');
    if (this.ui.parentNode._feed !== feed) { this.ui.parentNode._feed = feed; this.ui.parentNode.classList.toggle('dronecam', feed); } // the soldier's own read-outs give way to the drone's
    const busy = this.busy; if (this.ui.parentNode._busy !== busy) { this.ui.parentNode._busy = busy; this.ui.parentNode.classList.toggle('droneout', busy); } // (and stay away until it is packed up)
    if (feed) this.feedHud(pl, dr);
    if (this.tick++ % 8) return;
    style(this.kit, 'display', show && pl.mode === 'ground' ? 'flex' : 'none');
    const stance = (pl.box.on ? 'IN THE CRATE' : pl.under ? 'DIVING' : pl.swimming ? 'SWIMMING' : pl.prone ? 'PRONE' : pl.crouch ? 'CROUCHED' : 'STANDING') + (pl.rested ? ' · RESTED' : '');
    const item = (k, name, on, note = '') => `<span class="${on ? 'on' : ''}">${padKeys(`<b>${k}</b>`)}${name}${note ? ` <em>${note}</em>` : ''}</span>`;
    html(this.kit, `<span class="on stance">${stance}${pl.health < 30 ? ' <em class="inj">INJURED</em>' : ''}</span>`
      + item('F', 'FRAG', pl.grenades > 0, String(pl.grenades))
      + item('N', 'DRONE', true, ''));
    if (!dr.on && feed) html(this.uiText, dr.phase === 'return' && !dr.high ? 'AUTOPILOT CLIMBING CLEAR OF TERRAIN' : 'AUTOPILOT RETURNING TO OPERATOR');
    if (dr.on) { const gn = this.empAt; html(this.uiText, TOUCH ? '' : padKeys(`<b>Hold X</b> EXPLODE &nbsp;&nbsp; <b>E</b> EMP${gn && gn.poi.power !== false ? ' &middot; GENERATOR IN RANGE' : ''}`)); }
  }

  // the live read-outs on the drone feed
  feedHud(pl, dr) {
    const u = this.ux, g = this.g;
    if (this.tick % 8) return;
    const fl = dr.on ? g.time - dr.up : dr.t, s = Math.floor(fl);
    html(u.clock, `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`);
    html(u.mode, dr.on ? 'MANUAL' : 'AUTO');
    const d = Math.hypot(dr.pos.x - pl.pos.x, dr.pos.z - pl.pos.z), link = clamp(1 - d / (DRONE.range * 1.1), 0, 1);
    u.sig.forEach((e, i) => e.classList.toggle('on', link > i * 0.25));
    const deg = (((-dr.yaw * 180 / Math.PI) % 360) + 360) % 360;
    html(u.hdg, String(Math.round(deg) % 360).padStart(3, '0') + '&deg;');
    // a made-up grid reference: square letters from the map, then a five-figure easting and northing
    html(u.grid, `34T ${gridOf(dr.pos.x, dr.pos.z)}`);
    html(u.rng, `${Math.round(d)} m`);
    html(u.mk, String(this.marks.size));
  }
}
