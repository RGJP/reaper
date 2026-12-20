// Aim assist for touch screens, down the sights only. A thumb on glass can't make the last pixel of a
// correction, so this helps with that and nothing more. It never locks on: every part of it fades out
// towards the edge of a small zone round each enemy, and all of it but the settle works only while
// the player is turning the view themselves.
//  - slowdown: the view turns more slowly over an enemy, so the sights stay on him more easily
//  - pull: some of the player's own turning is bent towards the enemy (none at all if the view is still)
//  - tracking: with a finger down, the view follows part of an enemy's movement across the screen
//  - settle: raising the sights close to an enemy eases them part of the way onto him, at most
//    once every so often, so tapping AIM over and over doesn't work as a lock-on
import * as THREE from 'three';
import { angleWrap, clamp, smoothstep } from './util.js';
import { seeThrough } from './physics.js';

const AA = {
  radius: 1.4,             // metres round the chest where help starts...
  minA: 0.016, maxA: 0.1,  // ...as an angle: about 0.9° far off up to 5.7° close in
  range: 150,              // metres
  full: 0.55,              // full strength inside this share of the zone, fading to none at its edge
  slow: 0.55,              // the look slows by up to this much over the target
  pull: 0.4,               // up to this share of the player's own turning goes towards the target
  track: 0.65,             // share of the target's movement across the view that the view follows
  vert: 0.7,               // the vertical part of the pull, tracking and settle is weaker
  settle: 0.6,             // the settle closes this share of the gap...
  settleT: 0.2,            // ...over this many seconds
  settleCd: 1.5,           // seconds before raising the sights settles again
};
const _v = new THREE.Vector3(), _dir = new THREE.Vector3();

export class AimAssist {
  constructor(game) {
    this.g = game;
    this.on = true;
    this.bot = null; this.ty = 0; this.tp = 0; // the target last frame, and its bearing then
    this.wasAds = false; this.settleT = 0; this.settleAt = -99;
  }

  // The enemy best placed for help: the smallest miss, as a share of his zone, with a clear line to him.
  find(eye, yaw, pitch) {
    const g = this.g, cp = Math.cos(pitch);
    let best = null, bestK = 1;
    for (const b of g.bots) {
      if (!b.alive || b.mode !== 'ground' || b.reserve) continue;
      b.chest(_v);
      const x = _v.x - eye.x, y = _v.y - eye.y, z = _v.z - eye.z, h = Math.hypot(x, z), d = Math.hypot(h, y);
      if (d > AA.range || d < 0.8) continue;
      const ty = Math.atan2(-x, -z), tp = Math.atan2(y, h);
      const ey = angleWrap(ty - yaw) * cp, ep = tp - pitch, e = Math.hypot(ey, ep);
      const A = clamp(Math.atan(AA.radius / d), AA.minA, AA.maxA), k = e / A;
      if (k >= bestK) continue;
      // no help finding a man lying low in long grass: the assist must not work as a radar
      if (b.prone && g.world.grassAt(b.pos.x, b.pos.z) > 0.4) continue;
      if (!this.clear(eye, b, x, y, z, d)) continue;
      const a = b._aa || (b._aa = {});
      a.ty = ty; a.tp = tp; a.ry = angleWrap(ty - yaw); a.ey = ey; a.ep = ep; a.k = k;
      best = b; bestK = k;
    }
    return best;
  }

  // Line of sight, cached for a moment per soldier so each frame casts a ray or two at most.
  clear(eye, b, x, y, z, d) {
    const t = this.g.time;
    if (b._aaT !== undefined && t - b._aaT < 0.12) return b._aaClear;
    b._aaT = t;
    _dir.set(x / d, y / d, z / d);
    b._aaClear = !this.g.physics.raycast(eye, _dir, d - 0.6, seeThrough);
    return b._aaClear;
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
    const g = this.g;
    const ads = this.on && pl.fp && pl.alive && pl.mode === 'ground' && !pl.riding && !g.recon.drone.on && !g.hud.mapOpen;
    const rising = ads && !this.wasAds; this.wasAds = ads;
    if (!ads) { this.bot = null; this.settleT = 0; return [turnYaw, turnPitch]; }
    const eye = g.camera.position;
    const b = this.find(eye, pl.yaw, pl.pitch);
    if (!b) { this.bot = null; this.settleT = 0; return [turnYaw, turnPitch]; }
    const { ty, tp, ry, ey, ep, k } = b._aa;
    const w = smoothstep(1, AA.full, k); // full help over the middle of his zone, none at its edge
    const cp = Math.max(0.2, Math.cos(pl.pitch));
    let dy = 0, dp = 0;
    // slowdown
    const s = 1 - AA.slow * w;
    turnYaw *= s; turnPitch *= s;
    // pull, in proportion to the player's own turning and never past the target
    const m = Math.hypot(turnYaw * cp, turnPitch);
    const e = Math.hypot(ey, ep);
    if (m > 0 && e > 1e-5) {
      const p = Math.min(e, m * AA.pull * w);
      dy += (ey / e) * p / cp; dp += (ep / e) * p * AA.vert;
    }
    // tracking: follow part of the target's own drift across the view (his walking, and our strafing)
    if (fingerDown && this.bot === b && dt > 0) {
      const my = clamp(angleWrap(ty - this.ty), -0.03, 0.03), mp = clamp(tp - this.tp, -0.03, 0.03);
      dy += my * AA.track * w; dp += mp * AA.track * AA.vert * w;
    }
    // settle on raising the sights
    if (rising && g.time - this.settleAt > AA.settleCd) { this.settleT = AA.settleT; this.settleAt = g.time; }
    if (this.settleT > 0) {
      this.settleT -= dt;
      const f = 1 - Math.exp(-Math.log(1 / (1 - AA.settle)) / AA.settleT * dt);
      dy += ry * f; dp += ep * f * AA.vert;
    }
    this.bot = b; this.ty = ty; this.tp = tp;
    return [turnYaw + dy, turnPitch + dp];
  }
}
