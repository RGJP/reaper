// The moment a man makes him out, before the shout and the radio, time all but stands still: the view goes round to that man, and what he does
// with the gun he does at his own pace while everything else crawls. Down with him in time and nobody hears of it. Three times, and then not
// again for two minutes; two minutes without it bring all three back as well.
import { angleWrap, clamp } from './util.js';
import { buzz } from './haptics.js';

const R = {
  time: 5,       // seconds it lasts, by his own clock...
  slow: 0.045,   // ...while the world goes at this much of its pace
  into: 0.1, out: 0.4, // seconds to slow down, and to be back at full pace
  fell: 0.5,     // seconds more once the man is down, to see him go
  uses: 3, rest: 120,
  turn: 0.24, hold: 0.4, // the view is round on him after the one, and nothing the thumb was doing takes it off him before the other
  near: 160,     // metres: a fight already going on within this much of him, and there is nothing left to be quick about
};
const EYE = '<svg class="eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.9" fill="currentColor"/></svg>';
const BANG = '<svg viewBox="0 0 40 100" aria-hidden="true"><path d="M5 7Q5 2 10 2H30Q35 2 35 7L28.5 62Q28 67 23 67H17Q12 67 11.500 62Z"/><circle cx="20" cy="86" r="11"/></svg>';
const GLASS = '<svg class="glass" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12M6 21h12M7.5 3v3.6L12 12l4.5-5.4V3M7.5 21v-3.6L12 12l4.5 5.4V21"/><path d="M9.6 19h4.8" stroke-width="2.6"/></svg>';

export class Reflex {
  constructor(game) { this.g = game; this.k = 1; this.left = R.uses; this.fullAt = 0; this.on = null; this.off = false; this.took = false; }

  // A man has just made him out. True if time slows for it.
  spot(b) {
    const g = this.g, pl = g.player;
    if (this.off || this.on || this.left <= 0 || g.state !== 'play' || !pl.alive || pl.mode !== 'ground' || pl.riding || pl.chute || pl.climb || pl.under || pl.swimming || pl.swimK > 0.3 || pl.rest || pl.finisher || g.recon.drone.on || g.recon.use) return false;
    if (b.group && b.group.hot || g.bots.some((o) => o !== b && o.alive && o.state === 'combat' && !o.foe && o.pos.distanceTo(pl.pos) < R.near)) return false;
    this.on = { b, t: 0, end: R.time, free: false }; this.left--; this.fullAt = g.time + R.rest; this.took = true;
    if (g.hud.mapOpen) g.hud.toggleMap();
    if (pl.drag) pl.dropBody();
    pl.coinAim = pl.fragAim = false; if (!pl.box.on && !pl.hostage) pl.toGun();
    g.audio.slowed(true); buzz([26, 40, 26], { pri: 2 });
    return true;
  }
  stop() { if (!this.on) return; this.on = null; this.g.audio.slowed(false); }

  // How much of dt goes by for the world
  tick(dt) {
    const o = this.on, pl = this.g.player;
    if (o) {
      o.t += dt; if (!o.b.alive && o.end === R.time) o.end = Math.min(R.time, o.t + R.fell);
      if (o.t >= o.end || !pl.alive || pl.riding || pl.finisher || pl.mode !== 'ground') this.stop();
    }
    if (!pl.alive) { this.left = R.uses; this.k = 1; return dt; } // (the next man starts with all three)
    {
    }
    this.k = clamp(this.on ? this.k - dt / R.into : this.k + dt / R.out, R.slow, 1);
    if (this.left < R.uses && !this.on && this.g.time >= this.fullAt) this.left = R.uses;
    return dt * this.k;
  }

  // Which way he looks: swung round on to the man's chest, and kept there until he moves the view himself.
  look(pl, dt, yaw, pitch) {
    const o = this.on; if (!o || o.free || !o.b.alive) return [yaw, pitch];
    if (o.t > R.hold && Math.hypot(yaw, pitch) > 0.0012) { o.free = true; return [yaw, pitch]; }
    const c = this.g.camera.position, v = o.b.chest(this._v || (this._v = pl.pos.clone())), x = v.x - c.x, y = v.y + 0.08 - c.y, z = v.z - c.z, f = o.t < R.turn ? Math.min(1, dt / Math.max(dt, (R.turn - o.t) * 0.5)) : 1 - Math.exp(-14 * dt);
    return [angleWrap(Math.atan2(-x, -z) - pl.yaw) * f, (Math.atan2(y, Math.hypot(x, z)) - pl.pitch) * f];
  }

  // Over the head of the man who has made him out, for as long as it lasts and he is up: a red mark, so that it is plain who and why
  over(cam, W, H) {
    const o = this.on, b = o && o.b.alive && o.b.mode === 'ground' ? o.b : null; let e = this.mark; if (!b && !e) return;
    if (!e) { e = this.mark = document.createElement('div'); e.className = 'spotted'; e.innerHTML = BANG; document.getElementById('hud').appendChild(e); }
    let at = ''; if (b) {
      const r = this.g.recon, v = b.eye(this._h || (this._h = b.pos.clone())), c = cam.position, far = Math.hypot(v.x - c.x, v.y - c.y, v.z - c.z), t = o.t;
      v.y += 0.3; if (r.onScreen(v, cam)) { const q = r.spot2d, px = H / (2 * far * Math.tan(cam.fov * Math.PI / 360)) * r.mag, big = clamp(px * 0.62, H * 0.115, H * 0.22) * (t < 0.22 ? 1 + 0.5 * (1 - t / 0.22) : 1), top = clamp((0.5 - q.y / 2) * H, big + 4, H); // (as tall as a man's chest close to, never too small to see; it comes in with a jolt)
        at = `translate3d(${((q.x / 2 + 0.5) * W).toFixed(1)}px,${top.toFixed(1)}px,0) scale(${(big / 100).toFixed(3)})`; }
    }
    if (this.markAt === at) return; this.markAt = at; e.style.display = at ? 'block' : 'none'; if (at) e.style.transform = at;
  }

  // Beside the clock: an eye, a mark for each time it can still be used, and with none left an hourglass and how long it will be
  show(el) {
    const s = this.on ? Math.max(1, Math.ceil(this.on.end - this.on.t)) : this.left ? 0 : Math.max(1, Math.ceil(this.fullAt - this.g.time)), key = (this.on ? 'on' : this.left ? 'ready' : 'rest') + this.left + '|' + s;
    if (this.key === key && el.firstChild) return; this.key = key;
    el.className = 'reflex ' + (this.on ? 'on' : this.left ? 'ready' : 'rest');
    if (!el.firstChild) el.innerHTML = EYE + '<i></i><i></i><i></i>' + GLASS + '<b></b>';
    const q = el.children; for (let i = 0; i < 3; i++) q[i + 1].className = i < this.left ? '' : 'spent';
    q[5].textContent = this.on ? s : this.left ? '' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
}
