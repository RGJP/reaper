// Aim assist for touch screens. A thumb on glass shakes, and hides what it is aiming at, so with the sights up near an enemy the
// view leans towards him, chest to head. It helps a thumb that is aiming; it does not aim. Nothing draws the view with the thumb off
// the glass and the trigger let go, nor while he is changing magazines, and a man who moves has to be followed.
//  - slowdown: the view turns more slowly over an enemy
//  - pull: the player's own turning is bent towards him
//  - tracking: the view goes along with part of his movement across the screen (and of the player's own steps)
//  - magnet: a slight draw onto him, which takes a little off the recoil
//  - settle: raising the sights near an enemy brings them closer to him
//  - breaking away: only a real swipe (about half a centimetre of thumb) lets go of him, and then of him alone, for a moment
// Over the shoulder (the white dot, no sights) it is the same from the moment the trigger is pulled: the rifle coming up brings the dot
// closer to him. Before that the view only turns more slowly over an enemy, and is bent towards him as
// the thumb moves: walking about, nothing tugs at it.
import * as THREE from 'three';
import { angleWrap, clamp, smoothstep } from './util.js';
import { WEAPONS } from './weapons.js';

const AA = {
  radius: 2.3,             // metres round the chest where help starts...
  minA: 0.04, maxA: 0.165, // ...as an angle: about 2° far off up to 8° close in
  range: 130,              // metres
  full: 0.65,              // full strength inside this share of the zone, fading to none at its edge
  keep: 1.15,              // the zone of whoever it is locked on to is this much wider
  rise: 1.25,              // and everyone's is, at the moment the sights come up
  slow: 0.58,              // the look slows by up to this much over the target
  pull: 0.62,              // up to this share of the player's own turning goes towards the target
  track: 0.62,             // this share of his movement is followed
  magnet: 1.2,             // the slight draw onto him while firing, a rate per second...
  drag: 3.2,               // ...and while the thumb is moving; none under a thumb that only rests there
  linger: 0.2,             // seconds both go on after the thumb is lifted
  settle: 0.72,            // the settle closes this share of the gap...
  settleT: 0.16,           // ...over this many seconds
  snapT: 0.08,             // the same over the shoulder, where the rifle is up at once
  settleCd: 0.45,          // seconds before raising the sights settles again
  still: 0.0006,           // radians a frame below which the thumb counts as still
  away: 0.05,              // radians the thumb must ask for, away from him, to break the lock (a shake back and forth adds up to nothing)
  free: 0.45,              // seconds he is left alone after that
  body: 0.22,              // metres either side of the middle of him that count as on him
  neck: 0.42,              // metres from the chest up to the head: anywhere between is left as the player has it
  hip: 0.82,               // how much of it there is over the shoulder, with the rifle up...
  near: 0.5,               // ...and before it is
};
// Through a magnified scope everything moves several times faster on the screen, and the thumb turns the view
// that much less: a tighter zone, further out, a softer draw, and a smaller turn counts as the thumb moving.
const GLASS = { minA: 0.0235, range: 250, magnet: 0.9, drag: 2.1, still: 0.0001, slow: 0.56, away: 0.015 };
const _v = new THREE.Vector3(), _dir = new THREE.Vector3();

export class AimAssist {
  constructor(game) {
    this.g = game;
    this.on = true;
    this.bot = null; this.ty = 0; this.tp = 0; // the target last frame, and its bearing then
    this.was = 0; this.settleT = 0; this.settleLen = AA.settleT; this.settleAt = this.liveAt = -99;
    this.ax = this.ay = 0; this.left = null; this.leftUntil = -1; // where the thumb has been going of late (a shake adds up to nothing); whom it has just let go of
  }

  // The enemy best placed for help: the smallest miss, as a share of his zone, with a clear line to him.
  find(eye, yaw, pitch, glass, wide = 1) {
    const g = this.g, cp = Math.cos(pitch);
    let best = null, bestK = 1;
    for (const b of g.bots) {
      if (!b.alive || b.mode !== 'ground' || b.reserve || g.player.under && b.pos.y + 1 > g.player.level || (b === this.left && g.real < this.leftUntil)) continue;
      b.chest(_v);
      const x = _v.x - eye.x, y = _v.y - eye.y, z = _v.z - eye.z, h = Math.hypot(x, z), d = Math.hypot(h, y);
      if (d > (glass ? GLASS.range : AA.range) || d < 0.8) continue;
      const ty = Math.atan2(-x, -z), low = Math.atan2(y, h), tp = b.prone ? low : clamp(pitch, low, Math.atan2(y + AA.neck, h));
      const ey = angleWrap(ty - yaw) * cp, ep = tp - pitch, e = Math.hypot(ey, ep);
      const mine = b === this.bot, A = clamp(Math.atan(AA.radius / d), glass ? GLASS.minA : AA.minA, AA.maxA) * wide * (mine ? AA.keep : 1), k = e / A, rank = mine ? k * 0.5 : k; // (it stays with the one it has)
      if (k >= 1 || rank >= bestK) continue;
      // no help finding a man lying low in long grass: the assist must not work as a radar
      if (b.prone && g.world.grassAt(b.pos.x, b.pos.z) > 0.4) continue;
      if (!this.clear(eye, b, x, y, z, d)) continue;
      const a = b._aa || (b._aa = {});
      a.ty = ty; a.tp = tp; a.ry = angleWrap(ty - yaw); a.ey = ey; a.ep = ep; a.k = k; a.low = low; a.d = d;
      best = b; bestK = rank;
    }
    return best;
  }

  // Line of sight, cached for a moment per soldier so each frame casts a ray or two at most.
  clear(eye, b, x, y, z, d) {
    const t = this.g.real;
    if (b._aaT !== undefined && t - b._aaT < 0.12) return b._aaClear;
    b._aaT = t;
    _dir.set(x / d, y / d, z / d);
    b._aaClear = !this.g.physics.roundcast(eye, _dir, d - 0.6, eye, []);
    return b._aaClear;
  }

  // The rifle fires over the shoulder a frame after the press, before the dot has got to the man it is being drawn on to: a round
  // that leaves in that moment goes where the dot is about to be. Turns the direction to him, if so.
  lead(dir) {
    const b = this.bot, a = b && b._aa;
    if (this.broken || this.was !== 1 || !(this.settleT > 0) || !a || !b.alive || a.k > AA.full || Math.hypot(a.ey, a.ep) > 0.05) return;
    const c = Math.cos(a.tp); dir.set(-Math.sin(a.ty) * c, Math.sin(a.tp), -Math.cos(a.ty) * c);
  }

  // Called with the turn the player asked for this frame (radians, already scaled by sensitivity).
  // Returns the turn to apply.
  // A fault in here must never stop the game: it turns the assist off and the look carries on unassisted.
  apply(pl, dt, turnYaw, turnPitch, fingerDown) {
    if (this.broken) return [turnYaw, turnPitch];
    try {
      const r = this.assist(pl, dt, turnYaw, turnPitch, fingerDown);
      return Number.isFinite(r[0]) && Number.isFinite(r[1]) ? r : [turnYaw, turnPitch];
    }
    catch (e) { this.broken = true; console.error('aim assist turned off:', e); return [turnYaw, turnPitch]; }
  }

  assist(pl, dt, turnYaw, turnPitch, fingerDown) {
    const g = this.g, held = pl.held && pl.held(), gun = !!held && held.kind === 'weapon';
    const able = this.on && gun && pl.alive && pl.mode === 'ground' && (!pl.riding || pl.aboard) && !g.recon.drone.on && !g.hud.mapOpen;
    const ads = able && pl.fp, over = able && !ads && pl.overShoulder, hip = over && g.time < pl.upTill, soft = over && !hip, mode = ads ? 2 : hip ? 1 : 0;
    const rising = mode > this.was; if (mode !== this.was) this.bot = null; this.was = mode; // (seen from another place: nothing to follow yet)
    if (rising && g.real - this.settleAt > AA.settleCd) { this.settleT = this.settleLen = hip ? AA.snapT : AA.settleT; this.settleAt = g.real; }
    const none = () => { this.bot = null; return [turnYaw, turnPitch]; };
    { const u = Math.exp(-2 * dt); this.ax = (this.ax + turnYaw * Math.cos(pl.pitch)) * u; this.ay = (this.ay + turnPitch) * u; }
    if (!ads && !over || pl.reloadT > 0 || held.mag <= 0 || pl.dressing) { this.settleT = 0; return none(); } // (nothing to shoot with: his eyes are on the gun)
    if (fingerDown || g.input.mouse.l) this.liveAt = g.real; const live = g.real - this.liveAt < AA.linger;
    if (g.real < this.leftUntil && Math.hypot(this.ax, this.ay) > AA.away * 0.4) this.leftUntil = g.real + AA.free; // (and until it has done with moving on)
    const eye = g.camera.position, glass = ads && !!(pl.scoped || (WEAPONS[held.id] && WEAPONS[held.id].pip && pl.adsT > 0.6));
    const b = this.find(eye, pl.yaw, pl.pitch, glass, this.settleT > 0 ? AA.rise : 1);
    if (!b) { this.settleT = Math.max(0, this.settleT - dt); return none(); }
    const { ty, low: tp, ry, ey, ep, k, d } = b._aa, K = glass ? GLASS : AA, part = hip ? AA.hip : soft ? AA.near : 1;
    const cp = Math.max(0.2, Math.cos(pl.pitch)), e = Math.hypot(ey, ep), m = Math.hypot(turnYaw * cp, turnPitch), moving = m > K.still;
    // The player always wins: a swipe away from him breaks the lock. Shaking, or shifting about on his body, does not.
    if (this.bot !== b) this.ax = this.ay = 0;
    const high = ep ? this.ay : 0, away = Math.hypot(this.ax, high); // (up and down between his chest and his head is free)
    if (away > K.away && (e < AA.body / d || this.ax * ey + high * ep < 0)) { this.left = b; this.leftUntil = g.real + AA.free; this.settleT = 0; return none(); }
    // full help over most of his zone, none at its edge; and none for a quick turn that only passes over him
    const passing = this.bot === b || dt <= 0 ? 0 : smoothstep(2.5, 5, m / dt);
    const w = smoothstep(1, AA.full, k) * part * (1 - passing);
    let dy = 0, dp = 0;
    // slowdown
    const s = 1 - K.slow * w; turnYaw *= s; turnPitch *= ep ? s : 1 - 0.4 * w;
    // pull, in proportion to the player's own turning and never past the target
    if (m > 0 && e > 1e-5) { const p = Math.min(e, m * AA.pull * w); dy += (ey / e) * p / cp; dp += (ep / e) * p; }
    if (dt > 0 && !soft && (live || this.settleT > 0)) {
      // tracking: his own drift across the view (his walking, and our strafing)
      if (this.bot === b) { dy += clamp(angleWrap(ty - this.ty), -0.06, 0.06) * w * AA.track; dp += clamp(tp - this.tp, -0.06, 0.06) * w * AA.track; }
      // the magnet, softer under a moving thumb; the settle on raising the sights
      let rate = (moving ? K.drag : g.input.mouse.l ? K.magnet : 0) * w; if (this.settleT > 0) { this.settleT -= dt; rate = Math.max(rate, Math.log(1 / (1 - AA.settle)) / this.settleLen); }
      const f = 1 - Math.exp(-rate * dt); dy += (ry - dy) * f; dp += (ep - dp) * f;
    }
    // what it takes back of the recoil is not to be taken back again once the trigger is let go (player.js)
    if (dp < 0) pl.recoilPitch = Math.max(0, pl.recoilPitch + dp);
    this.bot = b; this.ty = ty; this.tp = tp;
    return [turnYaw + dy, turnPitch + dp];
  }
}
