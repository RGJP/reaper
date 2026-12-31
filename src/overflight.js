// Once in a while one of their helicopters crosses overhead on patrol: out of the distance, straight and level, close by over him, and
// away until it is too small to be seen. Its crew look for nobody and never turn in; it is there to be heard coming. It is a real one
// all the same (heli.js): it can be shot down. With their fuel at Murkwater burnt, none flies any more.
import * as THREE from 'three';
import { Helicopter } from './heli.js';
import { seeThrough } from './physics.js';

const FIRST = [180, 420], NEXT = [420, 900], AGAIN = 20; // seconds: to the first, from one to the next, and till it is tried again when it was no time for one
const FROM = 1700, TO = 1900, SPEED = 46, OVER = 44, SIDE = [0, 32]; // metres: where it comes from and goes to, m/s, height over the highest ground on its way, how far to one side of him
const between = ([a, b]) => a + Math.random() * (b - a);

export class Overflight {
  constructor(game, campaign) { this.g = game; this.c = campaign; this.h = null; this.t = between(FIRST); }
  // no moment for it: he is in a fight, under the ground or the water, in the air, or one of them is up already
  busy() {
    const g = this.g, c = this.c, pl = g.player, W = g.world;
    return !pl.alive || pl.mode !== 'ground' || pl.chute || pl.under || pl.ship && pl.ship.on || pl.riding && pl.ride.heli || c.fighting || W.below(pl.pos) || pl.pos.y < W.topAt(pl.pos.x, pl.pos.z) - 2
      || c.done('Murkwater Fuel Depot', 'fuel') || c.helis.some((h) => h.ai && !h.dead) || g.wx && g.wx.sight < 0.45;
  }
  // The way over him that lets it fly lowest, of a few at random
  course() {
    const p = this.g.player.pos, W = this.g.world, all = [];
    for (let i = 0; i < 6; i++) {
      const yaw = Math.random() * Math.PI * 2, fx = -Math.sin(yaw), fz = -Math.cos(yaw), s = between(SIDE) * (Math.random() < 0.5 ? -1 : 1), x = p.x - fz * s, z = p.z + fx * s; let top = -99;
      for (let d = -FROM; d <= TO; d += 40) top = Math.max(top, W.topAt(x + fx * d, z + fz * d));
      all.push({ yaw, fx, fz, x, z, top });
    }
    return all.sort((a, b) => a.top - b.top).slice(0, 3).find((q) => this.clear(q.x, q.top + OVER, q.z, q.fx, q.fz));
  }
  // no crane, mast or tower in its way, for the whole of its width
  clear(x, y, z, fx, fz) { const o = new THREE.Vector3(), d = new THREE.Vector3(fx, 0, fz); for (const s of [-4.5, 0, 4.5]) for (const u of [-3, 3]) if (this.g.physics.raycast(o.set(x - fx * FROM - fz * s, y + u, z - fz * FROM + fx * s), d, FROM + TO, seeThrough)) return false; return true; }
  start() {
    const q = this.course(); if (!q) { this.t = AGAIN; return null; } const y = q.top + OVER, h = this.h = new Helicopter(this.g, { kind: 'heli', done: true, pos: new THREE.Vector3(q.x - q.fx * FROM, y, q.z - q.fz * FROM), yaw: q.yaw, mesh: new THREE.Group(), solids: [] });
    h.passing = true; h.ai = { phase: 'pass', yaw: q.yaw, y, speed: SPEED, sees: false }; h.landed = h.onGround = false; h.rpm = 1; h.vel.set(q.fx * SPEED, 0, q.fz * SPEED); h.lastF = SPEED; h.pitch = -0.2; h.way = q; h.idle(0);
    this.c.helis.push(h); return h;
  }
  gone() { const h = this.h; this.h = null; this.t = between(NEXT); this.c.helis = this.c.helis.filter((q) => q !== h); h.dispose(); }
  update(dt) {
    const h = this.h; if (!h) { if ((this.t -= dt) > 0) return; if (this.busy()) this.t = AGAIN; else this.start(); return; }
    h.idle(dt); const p = this.g.player.pos, q = h.way;
    if (h.dead) { if (Math.hypot(h.pos.x - p.x, h.pos.z - p.z) > 700) this.gone(); } // (shot down: its wreck lies there as long as he is anywhere near)
    else if (!h.falling && (h.pos.x - q.x) * q.fx + (h.pos.z - q.z) * q.fz > TO) this.gone();
  }
}
