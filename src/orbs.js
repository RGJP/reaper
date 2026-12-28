// A small orange orb on the very thing an objective is about: on the screen to be copied, the padlock to be cut, the side of the missile
// where the charge goes. The dot on the map says where to go; this says what to use once he is there. It is drawn over the picture (so it
// stays orange through night vision and thermal), only where that thing is in plain sight, and goes out once the job is done.
import * as THREE from 'three';
import { clamp, damp } from './util.js';
import { seeThrough } from './physics.js';

const FAR = 70, MAX = 8, KEEP = 0.14; // how far off it is shown; how many at once; how far it stands off the thing
const _e = new THREE.Vector3(), _d = new THREE.Vector3();

export class Orbs {
  constructor(g, make) { this.g = g; this.els = Array.from({ length: MAX }, make); this.on = []; this.at = 0; this.known = new WeakMap(); }

  // Every place he could stand to do it, and the point on the thing he would then have in front of him.
  spots(t, part) {
    const key = part || t; let L = this.known.get(key); if (L && L.at.distanceToSquared(key.pos) < 0.01) return L;
    const g = this.g, C = g.campaign, P = g.physics, at = key.pos, one = { ...t, pos: at, done: false, armed: false, after: null }, who = { pos: new THREE.Vector3() }; L = [];
    for (let i = 0; i < 16; i++) for (let r = 0.6; r < t.reach - 0.1; r += 0.3) {
      const a = i / 16 * Math.PI * 2, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, y = P.groundAt(x, z, at.y + 0.7, 0.2);
      if (Math.abs(y - at.y) > 0.7 || P.blockedAt(x, z, y, 0.3)) continue; who.pos.set(x, y, z); if (!C.canCharge(who, one)) continue;
      _e.set(x, y + 1.15, z); _d.set(at.x, at.y + 1.1, at.z).sub(_e); const d = _d.length(); if (d < 0.05) continue; const h = P.raycast(_e, _d.divideScalar(d), d, null, false);
      // (and a little nearer to him if it is still within some part of the thing: seen from his eyes, and from over his shoulder)
      const e = _e.clone(), u = _d.clone(), over = e.clone().addScaledVector(u, -2.2); over.y += 0.75; e.y += 0.45; let p = null; for (let s = Math.max(0.1, (h ? h.t : d) - KEEP); s > 0.1; s -= 0.12) { p = new THREE.Vector3(x, y + 1.15, z).addScaledVector(u, s); if (this.clear(p, e) && this.clear(p, over)) break; }
      L.push({ from: who.pos.clone(), p: p || e }); break;
    }
    if (!L.length) L.push({ from: at.clone(), p: at.clone().setY(at.y + 1.2) }); L.at = at.clone(); this.known.set(key, L); return L;
  }

  // What there is to be done here, and where exactly
  *things() {
    const g = this.g, C = g.campaign, pl = g.player, b = C.focus(); if (!b || b.cleared || C.dist(b) > b.poi.half + 60) return;
    if (b.poi.lab) for (const [k, p] of g.world.lab.marks(pl)) yield [k, _e.copy(p)];
    for (const t of b.tasks) {
      if (t.done || t.armed || (t.after && !t.after.done)) continue;
      if (t.kind === 'hack' && t.screen) { const s = t.screen; yield [t, _e.set(s.x - Math.sin(s.yaw) * 0.14, s.y + 1.38, s.z - Math.cos(s.yaw) * 0.14)]; }
      else if (t.kind === 'rescue' && t.cell) { if (t.cell.lock && t.cell.lock.visible) { t.cell.lock.getWorldPosition(_e); _d.copy(t.pos).sub(_e).setY(0).normalize(); yield [t, _e.addScaledVector(_d, 0.1)]; } }
      else if (t.kind === 'track') { for (const o of t.todo()) yield [o, _e.copy(o.top).setY(o.top.y + 0.13)]; }
      else if (t.kind === 'photo') { for (const o of t.todo()) yield [o, _e.copy(o.top)]; }
      else if (t.kind === 'subs') { const q = b.poi.berth; if (q && q.ready && pl.under) for (const s of q.subs) if (!s.dead && !s.at) for (const w of s.points) if (!w.set) yield [w, _e.copy(w.pos)]; }
      else if (t.plant) for (const o of t.parts || [t]) if (!o.gone) {
        if (Math.hypot(o.pos.x - pl.pos.x, o.pos.z - pl.pos.z) > FAR + 10) continue;
        const L = this.spots(t, t.parts ? o : null), was = this.on.find((q) => q.k === o); let best = null, bd = 1e9; for (const s of L) { const d = s.from.distanceToSquared(pl.pos); if (d < bd) { bd = d; best = s; } }
        if (was && was.s && was.s !== best && L.includes(was.s) && Math.sqrt(was.s.from.distanceToSquared(pl.pos)) < Math.sqrt(bd) + 0.8) best = was.s; // (it does not hop about as he walks round it)
        yield [o, best.p, best];
      }
    }
  }

  clear(p, eye) { // nothing solid between
    _d.copy(eye).sub(p); const d = _d.length(); return d < 0.4 || !this.g.physics.raycast(p, _d.divideScalar(d), d - 0.2, seeThrough, true);
  }

  update(dt, cam, show, onScreen, style) {
    const g = this.g, pl = g.player;
    if (show && (this.at -= dt) <= 0) { // ten times a second is plenty
      this.at = 0.1; const next = []; for (const [k, p, s] of this.things()) { if (next.length >= MAX * 2) break; let o = this.on.find((q) => q.k === k); if (!o) o = { k, p: p.clone(), to: p.clone(), a: 0 }; o.to.copy(p); o.s = s; next.push(o); }
      const seen = (o) => this.clear(o.to, cam.position) || this.clear(o.to, _e.copy(pl.pos).setY(pl.pos.y + 1.6));
      for (const o of next) { o.d = o.to.distanceTo(cam.position); o.see = o.d < FAR && seen(o); if (!o.see && o.k.top && o.d < FAR) { o.to.y += 0.75; o.see = seen(o); } } // (a case with its lid up between: over the lid)
      next.sort((a, b) => a.d - b.d); this.on = next;
    }
    let i = 0; if (show) for (const o of this.on) {
      if (i >= MAX) break; for (const k of 'xyz') o.p[k] = damp(o.p[k], o.to[k], 12, dt); o.a = damp(o.a, o.see ? 1 : 0, 12, dt); if (o.a < 0.03) continue;
      const v = onScreen(o.p); if (!v) continue; const e = this.els[i++], d = o.p.distanceTo(cam.position), px = clamp(innerHeight * 0.085 * v.mag / (2 * d * Math.tan(cam.fov * Math.PI / 360)), 7, 17); // (as big as a thing of 8 cm there, never too small to find)
      style(e, 'display', 'block'); style(e, 'opacity', o.a.toFixed(2)); style(e, 'transform', `translate3d(${v.x.toFixed(1)}px,${v.y.toFixed(1)}px,0) scale(${(px / 12).toFixed(2)})`);
    }
    for (; i < MAX; i++) style(this.els[i], 'display', 'none');
  }
}