// What is seen while nobody is playing: the start screen, and the opening that tells how the operation came to this.
// Both are filmed on the island itself, with its own men, buildings and light: a camera, a place to stand it with a clear
// view, and an hour of the day chosen so that the sun stands where the picture wants it.
//  - menu(): the two operators on a rise above the site in hand, deep in the night, seen as they see it: through night vision
//  - the opening: a few shots of the island, one for each thing there is to know (story.js OPENING), then the menu's two men
// Nothing here changes the campaign: the player and his teammate are set down afresh when play starts (campaign.insert).
import * as THREE from 'three';
import { CORE as HALF } from './world.js';
import { clamp, lerp } from './util.js';
import { seeThrough } from './physics.js';

const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3();
// The look of it all: before sunrise, cold and misty, little colour, the lights still on where the enemy is.
const COLD = { light: 0.42, night: true, exp: 1.2, si: 1.5, hi: 0.95, top: '#142433', mid: '#3a5062' }, LOOK = { sat: 0.52, gain: [0.96, 1, 1.07], vig: 0.65 };
const GREY = { light: 0.8, exp: 1.35, si: 1.7, hi: 1.05, top: '#2c3a45', mid: '#66747e' }, HAZE = { color: '#62788a', near: 3, far: 210 };
// The start screen's night: a low moon ahead of them to the left, along their edges, mist down on the site, its lamps on. As bright as the goggles make it.
const NIGHT = { si: 2.2, hi: 0.55, exp: 0.82, bare: true }, DARK = { color: '#26384a', near: 3, far: 230 };
const TAU = Math.PI * 2;

export class Stage {
  constructor(g) { this.g = g; this.on = false; this.hour = 7; this.high = 0; this.shot = null; this.t = 0; this.fov = 40; this.focus = new THREE.Vector3(); }

  // ---------------- finding a place ----------------
  y(x, z) { return this.g.physics.groundAt(x, z, this.g.world.heightAt(x, z) + 1.2, 0.2); }
  sees(ax, ay, az, bx, by, bz) {
    _a.set(ax, ay, az); _d.set(bx - ax, by - ay, bz - az); const d = _d.length(); if (d < 0.01) return true;
    return !this.g.physics.raycast(_a, _d.divideScalar(d), d, seeThrough);
  }
  // how far one can see that way, up to a limit
  reach(x, y, z, yaw, max, tilt = 0) { const h = this.g.physics.raycast(_a.set(x, y, z), _d.set(-Math.sin(yaw), tilt, -Math.cos(yaw)).normalize(), max, seeThrough); return h ? h.t : max; }
  free(x, z, r = 0.8) {
    const W = this.g.world, y = W.heightAt(x, z);
    return Math.abs(x) < HALF - 30 && Math.abs(z) < HALF - 30 && !W.inWater(x, z, y + 0.4) && !this.g.physics.blockedAt(x, z, y + 0.2, r);
  }
  // Somewhere two men would lie up and look at a site: level, open ground that looks down on it, with room behind for the camera.
  rise(b) {
    const W = this.g.world, p = b.poi, far = p.half + 210, trees = [...W.trees, ...W.groves.flatMap((q) => (q.low ? [] : q.entries))].filter((t) => Math.abs(t.x - p.x) < far && Math.abs(t.z - p.z) < far); let best = null, bs = -1e9;
    for (let r = p.half + 55; r <= p.half + 190; r += 15) for (let i = 0; i < 32; i++) {
      const a = i / 32 * TAU, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (!this.free(x, z, 1.6) || !W.isClear(x, z, 2) || W.pathDist(x, z) < 6) continue;
      const y = W.heightAt(x, z), yaw = Math.atan2(x - p.x, z - p.z), fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx;
      if (Math.abs(W.heightAt(x + 2, z) - y) + Math.abs(W.heightAt(x, z + 2) - y) > 1.5) continue;
      let two = null; // his teammate, a step ahead or level with him, on the same ground
      for (const [k, q] of [[1, 1.75], [0.3, 1.6], [0.9, 1.35], [-0.2, 1.75]]) { const mx = x + fx * k + rx * q, mz = z + fz * k + rz * q, dy = W.heightAt(mx, mz) - y; if (dy > -0.45 && dy < 0.45 && this.free(mx, mz, 0.6)) { two = { x: mx, z: mz }; break; } }
      if (!two) continue;
      let ok = true; // the camera's side of it: open, and not under a bank
      for (const [k, s] of [[-3, -1.5], [-5, -2], [-6.5, -1], [-4, 1], [-2, -2.5]]) { const qx = x + fx * k + rx * s, qz = z + fz * k + rz * s; if (!this.free(qx, qz, 0.9) || Math.abs(W.heightAt(qx, qz) - y) > 1.3) { ok = false; break; } }
      if (!ok) continue;
      // trees: none between them and the camera or just in front, as few as may be further on
      let wood = 0; const cx = x - fx * 4, cz = z - fz * 4;
      for (const t of trees) {
        const dx = t.x - cx, dz = t.z - cz, d2 = dx * dx + dz * dz; if (d2 > 3600) continue;
        if (d2 < 9) { ok = false; break; }
        const al = dx * fx + dz * fz, ac = Math.abs(dx * rx + dz * rz); if (al < 0 || ac > al * 0.62 + 1.5) continue;
        if (al < 24) { ok = false; break; } wood += 60 / al;
      }
      if (!ok) continue;
      let open = 0; for (const o of [-0.35, -0.2, -0.08, 0.04, 0.16, 0.3]) open += this.reach(x, y + 1.9, z, yaw + o, 130, -0.02);
      // the site itself in plain sight: its buildings, from where the camera is
      let seen = 0; for (const o of [-0.5, -0.2, 0.15, 0.45]) if (this.sees(x - fx * 4, y + 1.6, z - fz * 4, p.x + rx * p.half * o - fx * p.half, p.h + 4, p.z + rz * p.half * o - fz * p.half)) seen++;
      const s = seen * 28 - wood * 2.2 + open / 6 + clamp(y - p.h, -10, 26) * 4.5 - Math.abs(r - p.half - 95) * 0.12;
      if (s > bs) { bs = s; best = { x, z, y, yaw, two, score: s }; }
    }
    return best;
  }
  // A place to stand the camera and look at something: r away, near the height asked for, nothing in between.
  angle(x, y, z, r, up, want = 0) {
    let best = null, bs = -1e9;
    for (const k of [1, 1.2, 0.85, 1.45, 0.7]) for (let i = 0; i < 24; i++) {
      const a = i / 24 * TAU, cx = x + Math.sin(a) * r * k, cz = z + Math.cos(a) * r * k, cy = Math.max(this.g.world.heightAt(cx, cz) + 0.5, y + up * k);
      if (this.g.physics.blockedAt(cx, cz, cy - 0.3, 0.5)) continue;
      let s = 0; for (const o of [-0.22, -0.1, 0, 0.1, 0.22]) { const d = this.reach(cx, cy, cz, a + o, r * k + 60, (y - cy) / (r * k) * 0.5); s += Math.min(d, r * k * 0.8) / (r * k) * 4 + Math.min(d, r * k + 60) / 60; }
      s -= Math.abs(k - 1) * 3 + Math.abs(Math.sin((a - want) / 2)) * 1.5;
      if (s > bs) { bs = s; best = { a, r: r * k, y: cy }; }
    }
    return best || { a: want, r, y: y + up };
  }

  // ---------------- the light ----------------
  // An hour's light with the sun put where the shot wants it: az is where it stands (as a yaw), el how high.
  // mist: { color, near, far }, what the air is like; look: { sat, gain, lift, vig }, the finish on the picture (post.js)
  light(tod, hour, az, el, wx, mist = null, look = null) { const g = this.g; this.hour = hour; this.mist = mist && { near: mist.near, far: mist.far, color: new THREE.Color(mist.color) }; this.look = look; g.applyTod({ ...tod, dir: [-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)] }, wx); }

  // ---------------- the two of them ----------------
  men(s) {
    const g = this.g, pl = g.player, m = g.mate, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), rx = -fz, rz = fx;
    this.spot = s; this.cast = true;
    pl.deploy(s.x, s.z, this.y(s.x, s.z), s.yaw); pl.bodyYaw = s.yaw - 0.12; pl.pitch = 0;
    m.reset(); const { x: mx, z: mz } = s.two || { x: s.x + fx + rx * 1.75, z: s.z + fz + rz * 1.75 };
    m.pos.set(mx, this.y(mx, mz), mz); m.yaw = s.yaw - 0.3; m.onGround = true; m.crouch = m.wantCrouch = true; m.aiming = false;
    for (let i = 0; i < 40; i++) this.pose(0.05); // (settled into it before anyone looks)
  }
  pose(dt) {
    const g = this.g, pl = g.player, m = g.mate, s = pl.animState, h = pl.inv.find((x) => x.kind === 'weapon' && x.id === 'ar') || pl.held();
    if (!this.cast) { pl.model.root.visible = m.model.root.visible = false; return; }
    const sway = Math.sin(this.t * 0.31) * 0.5 + Math.sin(this.t * 0.173 + 1) * 0.5;
    pl.setHeld('rifle', h); pl.vel.set(0, 0, 0); pl.look = this.shot && this.shot.nvg ? 0.55 + sway * 0.3 : sway * 0.3; // (by night their heads are turned, so that the goggles stand out against the ground)
    Object.assign(s, { weapon: 'rifle', ready: 0, sprint: false, prone: false, equip: 1, turn: 0, grab: 0, use: null, climb: null, vault: null, chute: null, riding: false, seat: null, drag: 0, knife: 0, land: 0, touchdown: 0, throwing: false });
    pl.crouch = false; pl.onGround = true; pl.gun.pose(-1, 9, false); pl.gun.setSuppressed(true); pl.model.root.visible = true; pl.updateModel(dt);
    m.vel.set(0, 0, 0); m.look = Math.sin(this.t * 0.23 + 2) * (this.shot && this.shot.nvg ? 0.2 : 0.35) + (this.shot && this.shot.nvg ? 0.95 : 0); m.crouch = true; m.prone = false; m.pitchWant = 0; m.pose(dt);
  }

  // ---------------- shots ----------------
  // cam(k, t) sets _c (where the camera is) and _a (what it looks at); k runs 0 to 1 over `secs`, then creeps on.
  cut(shot) {
    const g = this.g; this.on = true; this.shot = shot; this.t = 0; this.cast = false;
    this.high = shot.high || 0; this.fov = shot.fov || 40; g.setOptic(shot.nvg ? 'nvg' : 'off'); this.goggles(!!shot.nvg); if (shot.start) shot.start(); if (shot.nvg) { g.optic = ''; g.setOptic('nvg'); } // (again, as if just switched on: its gain goes by the hour that has now been set)
    this.film(0); g.world.cullTick = 0; g.updateAtmosphere(0, this.high);
  }
  // both men's goggles down over their eyes, or up
  goggles(on) { const pl = this.g.player, m = this.g.mate; pl.nodWant = pl.nodT = m.nodT = on ? 1 : 0; pl.nodNext = null; pl.updateNods(0); }
  film(dt) {
    const g = this.g, s = this.shot, c = g.camera; this.t += dt;
    s.cam(this.t / (s.secs || 20), this.t);
    const w = Math.max(this.g.world.heightAt(_c.x, _c.z) + 0.35, _c.y); c.position.set(_c.x, w, _c.z); c.lookAt(_a);
    // the lens: a long one, the same picture top to bottom on a phone as on a television
    if (c.fov !== this.fov) { c.fov = this.fov; c.updateProjectionMatrix(); }
    this.focus.copy(s.focus || _a);
  }
  update(dt) {
    const g = this.g; g.time += dt; this.film(dt);
    // the land is heard as soon as the browser lets anything be (the first touch or click)
    if (g.audio.ctx) { const c = g.camera.position; g.audio.setListener(c, 0); g.audio.scape(dt, { w: g.world.biomeAt(c.x, c.z), night: false, gust: 0.4, indoor: false }); } this.pose(dt);
    if (this.shot.alive) { g.campaign.lamps.update(dt); g.campaign.alarms.update(dt); }
    if (this.shot.alive) for (const b of g.bots) if (b.alive && b.mode !== 'off' && b.pos.distanceToSquared(g.camera.position) < 150 * 150) b.update(dt); // the garrison goes about its rounds
  }
  end() { this.goggles(false); this.g.setOptic('off'); this.on = false; this.shot = null; this.cast = false; const g = this.g, m = g.mate; m.on = false; m.model.root.visible = false; m.reset(); g.camera.fov = g.settings.fov; g.camera.updateProjectionMatrix(); g.world.cullTick = 0; }

  // Where the two of them stand: above Timberline Depot, where it went wrong, or whichever site has a better view of it.
  overlook() {
    if (this.over) return this.over;
    const C = this.g.campaign, L = C.bases.map((b) => { const s = this.rise(b); if (s) { s.b = b; if (this.g.world.biomeId(s.x, s.z) === 'autumn') s.score -= 120; if (b.name === 'Timberline Depot') s.score += 40; } return s; }).filter(Boolean).sort((a, b) => b.score - a.score);
    return (this.over = L[0] || { ...C.fallback(C.bases[0]), yaw: 0, b: C.bases[0] });
  }
  menuShot(TOD, WX) {
    const s = this.overlook(), fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), rx = -fz, rz = fx;
    return {
      fov: 34, alive: true, nvg: true, focus: new THREE.Vector3(s.x + fx * 12, s.y, s.z + fz * 12),
      start: () => { this.men(s); this.light({ ...TOD.night, ...NIGHT }, 1, s.yaw + 1.0, 0.32, WX.clear, DARK, LOOK); },
      // behind them and to the left, so they stand in the right of the picture, drifting a little
      cam: (k, t) => {
        const d = 3.6 - 0.22 * Math.sin(t * 0.06), o = -1.15 + 0.16 * Math.sin(t * 0.083);
        _c.set(s.x - fx * d + rx * o, s.y + 1.5 + 0.05 * Math.sin(t * 0.1), s.z - fz * d + rz * o);
        const w = clamp(3.6 - (this.g.camera.aspect - 1.6) * 4.2, 0.9, 3.6); // (turned a little to the right on a narrower screen, so both are in it)
        _a.set(_c.x + fx * 20 + rx * w, _c.y + 0.12, _c.z + fz * 20 + rz * w);
      },
    };
  }

  // where a shot begins, and what it looks at
  place(name, TOD, WX) { this.openingShot(name, TOD, WX).cam(0, 0); return [{ x: _c.x, z: _c.z }, { x: _a.x, z: _a.z }]; }
  // The shots of the opening, by name (story.js OPENING says which goes with which words).
  openingShot(name, TOD, WX) {
    const g = this.g, C = g.campaign, W = g.world, base = (n) => C.bases.find((b) => b.name === n) || C.bases[0], task = (b, k) => b.tasks.find((t) => t.kind === k) || b.tasks[0];
    if (name === 'island') { // in over the shore, before the sun is up
      const b = this.overlook().b.poi, a = Math.atan2(b.x, b.z), n = HALF - 30, ex = Math.sin(a) * n, ez = Math.cos(a) * n;
      return { secs: 16, fov: 40, high: 1, start: () => this.light({ ...TOD.dawn, ...GREY }, 6.4, a + 0.35, 0.1, WX.clear, { color: '#5f7587', near: 20, far: 620 }, LOOK),
        cam: (k) => { const s = 110 * k; _c.set(ex - Math.sin(a) * s, 74 - 10 * Math.min(1, k), ez - Math.cos(a) * s); _a.set(_c.x - Math.sin(a) * 100, _c.y - 24, _c.z - Math.cos(a) * 100); } };
    }
    if (name === 'shells') { const p = task(base('Timberline Depot'), 'ammo').pos, v = this.angle(p.x, p.y + 1, p.z, 5.2, 1.3);
      return { secs: 16, fov: 36, alive: true, start: () => this.light({ ...TOD.dawn, ...GREY }, 6.4, v.a + 1.3, 0.3, WX.clear, HAZE, LOOK),
        cam: (k) => { const a = v.a + lerp(-0.16, 0.16, k), r = v.r * lerp(1.08, 0.9, Math.min(1, k)); _c.set(p.x + Math.sin(a) * r, v.y, p.z + Math.cos(a) * r); _a.set(p.x - Math.cos(a) * r * 0.13, p.y + 0.42, p.z + Math.sin(a) * r * 0.13); } }; }
    if (name === 'crate') { const p = task(base('Timberline Depot'), 'ammo').pos, v = this.angle(p.x, p.y + 1, p.z, 3.7, 1.1, this.angle(p.x, p.y + 1, p.z, 5.2, 1.3).a + 1.1); // the same stack, close to
      return { secs: 14, fov: 30, alive: true, start: () => this.light({ ...TOD.dawn, ...GREY }, 6.4, v.a + 1.1, 0.24, WX.clear, HAZE, LOOK),
        cam: (k) => { const a = v.a + lerp(0.12, -0.1, k); _c.set(p.x + Math.sin(a) * v.r, v.y, p.z + Math.cos(a) * v.r); _a.set(p.x - Math.cos(a) * v.r * 0.14, p.y + 0.62, p.z + Math.sin(a) * v.r * 0.14); } }; }
    if (name === 'camp') { const p = task(base('Camp Halberd'), 'heli').pos, v = this.angle(p.x, p.y + 1.5, p.z, 15, 1.2); // Corvane's headquarters, across the helicopter on its pad
      return { secs: 16, fov: 38, alive: true, start: () => this.light({ ...TOD.dawn, ...COLD, exp: 1.5 }, 6, v.a + 0.3, 0.12, WX.clear, HAZE, LOOK),
        cam: (k) => { const a = v.a + lerp(-0.14, 0.12, k); _c.set(p.x + Math.sin(a) * v.r, v.y, p.z + Math.cos(a) * v.r); _a.set(p.x - Math.cos(a) * v.r * 0.1, p.y + 1.3, p.z + Math.sin(a) * v.r * 0.1); } }; }
    if (name === 'deal') { const q = base('Timberline Depot').poi, v = this.angle(q.x, q.h + 2, q.z, q.half + 14, 17); // over the wire of the depot, by night
      return { secs: 18, fov: 40, alive: true, start: () => this.light({ ...TOD.dawn, ...COLD, light: 0.34, exp: 1.6 }, 5.5, v.a + 0.5, 0.2, WX.clear, { color: '#2c3a46', near: 15, far: 240 }, LOOK),
        cam: (k) => { const a = v.a + lerp(-0.1, 0.1, k); _c.set(q.x + Math.sin(a) * v.r, v.y, q.z + Math.cos(a) * v.r); _a.set(q.x, q.h - 3, q.z); } }; }
    if (name === 'launcher') { const p = task(base('Fort Copper Ridge'), 'sam').pos, v = this.angle(p.x, p.y + 2, p.z, 12, 0.4);
      return { secs: 16, fov: 36, alive: true, start: () => this.light({ ...TOD.dawn, ...GREY }, 6.4, v.a + 0.4, 0.16, WX.clear, HAZE, LOOK),
        cam: (k) => { const a = v.a + lerp(0.12, -0.12, k); _c.set(p.x + Math.sin(a) * v.r, v.y - 0.3, p.z + Math.cos(a) * v.r); _a.set(p.x - Math.cos(a) * v.r * 0.1, p.y + 2.1, p.z + Math.sin(a) * v.r * 0.1); } }; }
    return this.menuShot(TOD, WX);
  }
}
