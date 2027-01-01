// Air support: heavy mortars, called in through the drone's camera. A red ring lies on the ground wherever its crosshair points;
// the button held for two seconds sends the request for that spot. Reaper 1 makes the call for fire over the radio, BANDIT (the
// friendly forces' mortars on the island) reads it back and gives the time of flight, and seven seconds later it comes down.
import { VESARA } from './ruins.js';
import * as THREE from 'three';
import { TOUCH } from './touch.js'; import { padText } from './padkeys.js';
import { buzz } from './haptics.js';

export const BOOM = 0.5; // seconds the button is held before the drone goes off (recon.js): a touch by mistake does nothing
const HOLD = 2, RADIUS = 26, FLIGHT = 7, FIRE = 11, ROUNDS = 30, MORE = 40, RELOAD = 10, SEE = 300, PIT = 0.75; // (PIT: how much of a charge's crater each round leaves)
const SAFE = RADIUS + 14;  // nearer to himself than this it is not fired
const CLOSE = 120;         // nearer than this it is called danger close
const ME = 'REAPER 1', BANDIT = 'BANDIT', RINGS = 10, SEGS = 48;
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), _d = new THREE.Vector3(), _o = new THREE.Vector3(), _u = new THREE.Vector3();
const through = (c) => c.kind === 'tree' || c.kind === 'fence'; // (what a shell falls through, and the camera looks past)

// the grid reference of a place, as on the drone's feed: metres east and north
export const gridOf = (x, z) => `KS ${String(Math.round(x + 5000)).padStart(5, '0')} ${String(Math.round(5000 - z)).padStart(5, '0')}`;

// a disc that lies on the ground, red for mortars. k: how much of it is filled in, from the middle out (below nought: its edge alone)
export class Zone {
  constructor(g, rgb = [1, 0.07, 0.03]) {
    this.g = g; this.rgb = rgb; const n = 1 + RINGS * (SEGS + 1), p = new Float32Array(n * 3), r = new Float32Array(n), ix = [];
    for (let i = 0; i < RINGS; i++) for (let s = 0; s <= SEGS; s++) r[1 + i * (SEGS + 1) + s] = (i + 1) / RINGS;
    for (let s = 0; s < SEGS; s++) { ix.push(0, 2 + s, 1 + s); for (let i = 0; i < RINGS - 1; i++) { const a = 1 + i * (SEGS + 1) + s, b = a + SEGS + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', (this.pos = new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage))); geo.setAttribute('r', new THREE.BufferAttribute(r, 1)); geo.setIndex(ix);
    this.u = { k: { value: 0 }, a: { value: 1 }, c: { value: new THREE.Color() } };
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: this.u,
      vertexShader: 'attribute float r; varying float vR; void main() { vR = r; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float k, a; uniform vec3 c; varying float vR;
        void main() {
          float w = fwidth(vR), line = smoothstep(1.0 - max(0.035, w * 2.5) - w, 1.0 - max(0.035, w * 2.5), vR), full = 1.0 - smoothstep(k - w, k + w, vR);
          gl_FragColor = vec4(c, a * max(line * 0.85, 0.14 * step(0.0, k) + full * step(0.001, k) * 0.26));
#include <finish_plain>

        }` });
    this.m = new THREE.Mesh(geo, mat); this.m.frustumCulled = false; this.m.renderOrder = 62; this.m.visible = false; g.scene.add(this.m); this.at = new THREE.Vector3(1e9, 0, 0);
  }
  // p: its middle. If that is up on something (a roof, the deck of a rig), all of it lies that much higher
  lay(p) {
    const { x, z } = p; if (Math.abs(x - this.at.x) + Math.abs(p.y - this.at.y) + Math.abs(z - this.at.z) < 0.04) return; this.at.copy(p);
    const W = this.g.world, lv = W.waterLevel(x, z, p.y), up = p.y - Math.max(W.landAt(x, z, p.y), lv) + 0.3, y = (a, b) => Math.max(W.landAt(a, b, p.y), lv) + up, P = this.pos; P.setXYZ(0, x, y(x, z), z);
    for (let i = 0; i < RINGS; i++) { const l = RADIUS * (i + 1) / RINGS; for (let s = 0; s <= SEGS; s++) { const q = s / SEGS * Math.PI * 2, a = x + Math.cos(q) * l, b = z + Math.sin(q) * l; P.setXYZ(1 + i * (SEGS + 1) + s, a, y(a, b), b); } }
    P.needsUpdate = true;
  }
  // over: drawn over everything, as the feed's own overlay; seen with his own eyes it lies on the ground
  show(on, k = 0, a = 1, over = true) { this.m.visible = on; this.u.k.value = k; this.u.a.value = a; this.m.material.depthTest = !over; const o = this.g.optic; if (o && o !== 'off') this.u.c.value.setRGB(1, 1, 1); else this.u.c.value.setRGB(...this.rgb); } // (red would be all but black through night vision)
}

export class AirSupport {
  constructor(game) {
    this.g = game; this.state = 'ready'; this.hold = 0; this.held = false; this.t = 0; this.spot = null; this.near = false; this.target = null; this.shells = []; this.script = []; this.free = 0; this.wait = [];
    this.aimZone = new Zone(game); this.lockZone = new Zone(game);
    this.el = document.createElement('div'); this.el.id = 'fires'; document.getElementById('hud').appendChild(this.el);
    this.ui = document.createElement('div'); this.ui.className = 'air'; this.ui.innerHTML = '<span></span><b><i></i></b>'; game.recon.ui.appendChild(this.ui);
    const geo = new THREE.CylinderGeometry(0.02, 0.13, 5, 6).translate(0, 2.5, 0); this.streaks = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#2a2623', transparent: true, opacity: 0.7, depthWrite: false })); m.visible = false; m.frustumCulled = false; game.scene.add(m); return m; });
  }
  // from the request until the smoke of it clears: the feed is not cut for a fight it started itself
  get active() { return this.state !== 'ready' && this.state !== 'reload'; }

  // ---- the drone's crosshair (recon.js, every frame it is flown) ----
  // the middle of the ring for where it points; null where that is nowhere
  point(dr) {
    const g = this.g, W = g.world; _d.set(-Math.sin(dr.yaw) * Math.cos(dr.pitch), Math.sin(dr.pitch), -Math.cos(dr.yaw) * Math.cos(dr.pitch));
    const h = g.physics.raycast(dr.pos, _d, SEE, through); if (!h) return null;
    const p = h.point.clone(), lv = W.waterLevel(p.x, p.z, p.y); if (p.y < lv && dr.pos.y > lv && _d.y < 0) p.copy(dr.pos).addScaledVector(_d, (lv - dr.pos.y) / _d.y); return this.middle(p, dr);
  }
  aim(dt, input, at) {
    const g = this.g, W = g.world; if (this.state !== 'ready') { this.hold = 0; this.held = false; return; } this.spot = at;
    this.near = !!this.spot && Math.hypot(this.spot.x - g.player.pos.x, this.spot.z - g.player.pos.z) < SAFE;
    this.own = !!this.spot && !!W.friendly(this.spot.x, this.spot.z, RADIUS + 14); // (nor on BANDIT's own posts. The men he has sent in keep out from under it by themselves: raid.js)
    this.old = !!this.spot && W.spared(this.spot.x, this.spot.z, RADIUS); // (nor on the old city, with its name on every army's list of what is not to be fired on)
    const on = input.down('KeyG') && !!this.spot && !this.near && !this.own && !this.old; if (on && !this.held) buzz(12);
    this.held = on; this.hold = on ? this.hold + dt : 0; // (let go before it is sent, and it is off)
    if (this.hold >= HOLD) this.request(this.spot);
  }

  // Where the ring's middle has to be for the crosshair to sit in the middle of it as it is seen: the far half of a ring looks
  // smaller than the near half, so that is a little beyond the point under the crosshair (p).
  middle(p, dr) {
    const W = this.g.world, sy = Math.sin(dr.yaw), cy = Math.cos(dr.yaw), sp = Math.sin(dr.pitch), lv = W.waterLevel(p.x, p.z, p.y), y = (a, b) => Math.max(W.landAt(a, b, p.y), lv), up = Math.max(0, p.y - y(p.x, p.z)); _u.set(sy * sp, Math.cos(dr.pitch), cy * sp);
    let near = -RADIUS, far = RADIUS; for (let n = 0; n < 14; n++) {
      const s = (near + far) / 2, x = p.x - sy * s, z = p.z - cy * s; let lo = 1e9, hi = -1e9;
      for (let i = 0; i < 16; i++) { const a = x + Math.cos(i * Math.PI / 8) * RADIUS, b = z + Math.sin(i * Math.PI / 8) * RADIUS; _o.set(a, y(a, b) + up, b).sub(dr.pos); const t = _o.dot(_u) / Math.max(0.5, _o.dot(_d)); if (t < lo) lo = t; if (t > hi) hi = t; }
      if (lo + hi < 0) near = s; else far = s;
    }
    const s = (near + far) / 2, x = p.x - sy * s, z = p.z - cy * s; return new THREE.Vector3(x, y(x, z) + up, z);
  }

  // Everything said over the radio about the mortars and the ambush: one after another, nobody talks over anybody
  talk(who, line, secs) { if (this.g.time < this.free - 0.05 || this.wait.length) { this.wait.push([who, line, secs, this.g.time]); return; } this.free = this.g.time + secs; this.g.hud.friend(who, line, secs, 2); }
  // where rounds are about to come down, or are coming down
  get falling() { return this.state === 'call' || this.state === 'flight' || this.state === 'fire' ? this.target : null; }

  // how many rounds they have for each call: short of them, until what Corvane had hidden in the ruins is theirs
  get rounds() { return this.g.campaign.done(VESARA, 'hold') ? MORE : ROUNDS; }
  request(p) {
    const g = this.g, pl = g.player, grid = gridOf(p.x, p.z), dx = p.x - pl.pos.x, dz = p.z - pl.pos.z; this.hold = 0; this.state = 'call'; this.t = 0; this.target = p.clone(); this.sentAt = g.time; buzz([40, 50, 70], { pri: 2 });
    const mils = Math.round(((Math.atan2(dx, -dz) * 3200 / Math.PI) + 6400) % 6400 / 10) * 10 % 6400, near = Math.hypot(dx, dz) < CLOSE;
    const seen = [...g.recon.marks.keys()].filter((b) => b.alive && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < RADIUS + 4).length, what = seen > 1 ? `${seen} infantry in the open` : seen ? 'Rifleman in the open' : 'Enemy position';
    const say = (t, who, line, secs) => this.script.push({ t, fn: () => this.talk(who, line, secs) });
    this.script = [];
    say(0, ME, `${BANDIT[0] + BANDIT.slice(1).toLowerCase()}, this is Reaper 1. Fire for effect, grid ${grid}. Over.`, 3.9);
    say(3.9, ME, `Direction ${String(mils).padStart(4, '0')} mils. ${what}${near ? ', danger close' : ''}. Over.`, 3.3);
    say(7.2, BANDIT, `Reaper 1, Bandit. Fire for effect, grid ${grid}. Out.`, 3.6);
    say(10.8, BANDIT, `Three tubes, high explosive. Shot, over. Splash in ${FLIGHT} seconds.`, 3.6);
    this.script.push({ t: 10.8, fn: () => { this.state = 'flight'; this.due = this.t + FLIGHT; for (let i = 0; i < 3; i++) g.audio.tube(0.5 + i * 0.42); this.plan(); } });
  }
  // where and when each one falls: spread over the whole of the zone, no two in the same place
  plan() {
    const SHELLS = this.rounds, T = this.target, turn = Math.random() * 6.283, order = Array.from({ length: SHELLS }, (_, i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    this.shells = order.map((k, i) => { const l = (RADIUS - 1.5) * Math.sqrt((k + 0.4) / SHELLS), a = turn + k * 2.39996 + (Math.random() - 0.5) * 0.4; return { x: T.x + Math.cos(a) * l, z: T.z + Math.sin(a) * l, t: this.due + (i ? i * (FIRE - 0.2) / (SHELLS - 1) + (Math.random() - 0.5) * 0.24 : 0) }; });
  }
  land(s) {
    const g = this.g, W = g.world, lv = W.waterLevel(s.x, s.z), p = this.fall(s);
    if (p.y < lv - 0.3) { p.y = lv; g.effects.waterspout(p, 0.55); g.audio.splash(p, 1); g.campaign.explode(p, 9, 300); for (const v of g.campaign.vehicles) if (v.boat && !v.dead && v.pos.distanceTo(p) < 5) v.wreck(p); for (const m of g.mines.near(p.x, p.z, 7)) g.mines.blow(m); return; }
    g.campaign.c4.blow({ pos: p, n: UP, host: null }, { radius: 11, power: 340, shell: true, dig: PIT });
  }
  // the first thing under the sky there
  fall(s) { if (s.p) return s.p; const y = this.g.world.heightAt(s.x, s.z), h = this.g.physics.raycast(_o.set(s.x, y + 90, s.z), DOWN, 140, through); return h ? h.point.clone() : new THREE.Vector3(s.x, y, s.z); }

  update(dt) {
    const g = this.g; this.t += dt;
    if (!g.player.alive && this.state !== 'ready') { this.state = 'ready'; this.script = []; this.shells = []; }
    if (!g.player.alive) this.wait.length = 0; if (this.wait.length && g.time >= this.free) { const [who, line, secs, at] = this.wait.shift(); if (g.time - at < 9) { this.free = g.time + secs; g.hud.friend(who, line, secs, 2); } }
    for (const e of this.script.filter((q) => q.t <= this.t)) { this.script.splice(this.script.indexOf(e), 1); e.fn(); }
    if (this.state === 'flight' && this.t >= this.due) { this.state = 'fire'; this.alive = g.bots.filter((b) => b.alive && b.mode !== 'off'); }
    if (this.state === 'flight' || this.state === 'fire') {
      let n = 0;
      for (const s of [...this.shells]) {
        const left = s.t - this.t; if (left < 1.5 && !s.heard) { s.heard = true; g.audio.incoming(this.fall(s), left); }
        if (left < 0.3 && left > 0 && n < 4) { const m = this.streaks[n++]; m.visible = true; m.position.copy(this.fall(s)); m.position.y += left * 230; }
        if (left <= 0) { this.shells.splice(this.shells.indexOf(s), 1); this.land(s); }
      }
      for (; n < 4; n++) this.streaks[n].visible = false;
      if (this.state === 'fire' && this.t > this.due + FIRE && !this.shells.length) this.complete();
    } else if (this.streaks[0].visible) for (const m of this.streaks) m.visible = false;
    if (this.state === 'done' && this.t > 8) this.state = 'reload'; // (the wait runs from the last round)
    if (this.state === 'reload' && this.t > RELOAD) this.state = 'ready';
    this.draw();
  }
  complete() {
    const g = this.g, T = this.target, n = this.alive.filter((b) => !b.alive && Math.hypot(b.pos.x - T.x, b.pos.z - T.z) < RADIUS + 14).length; this.state = 'done'; this.t = 0;
    this.script = [{ t: 0.9, fn: () => this.talk(BANDIT, 'Rounds complete, over.', 2.4) }, { t: 3.4, fn: () => this.talk(ME, `End of mission. ${n ? `${n} enemy killed` : 'Target area hit'}. Good shooting, Bandit. Out.`, 3) }];
  }

  // ---- what is seen of it ----
  draw() {
    const g = this.g, dr = g.recon.drone, fly = dr.on, S = this.state, k = this.hold / HOLD;
    this.aimZone.show(fly && S === 'ready' && this.held && !!this.spot, k, 0.55 + 0.45 * Math.min(1, k * 5)); if (this.aimZone.m.visible) this.aimZone.lay(this.spot);
    // once it is called in, the ring is gone: it blinks out as the request is sent, and nothing marks the place from then on
    const out = S === 'call' ? 1 - this.t / 0.9 : 0; this.lockZone.show(out > 0, 1, Math.max(0, out), g.recon.camMix > 0.9); if (out > 0) this.lockZone.lay(this.target);
    const left = Math.ceil(this.due - this.t - 0.02), txt = S === 'flight' ? `Rounds inbound <b>0:${String(Math.max(0, left)).padStart(2, '0')}</b>` : S === 'fire' ? 'Rounds impacting' : '';
    if (txt !== this.txt) { this.txt = txt; this.el.innerHTML = txt; this.el.style.display = txt ? 'block' : 'none'; }
    // under the crosshair: how far the request has got
    const sent = S === 'call' && g.time - this.sentAt < 1.6, boom = g.recon.boomK / BOOM, line = !fly ? '' : boom > 0 ? 'Setting off the drone · keep holding' : sent ? 'Request sent' : S !== 'ready' ? '' : k > 0 ? 'Requesting air support · keep holding' : g.raid.hold > 0 || g.time - g.raid.sentAt < 1.6 ? '' : this.near ? 'Air support: too close to you' : this.own ? 'Air support: friendly forces there' : this.old ? 'Air support: protected ruins' : !TOUCH && this.spot ? padText('Hold G for air support') : '';
    const sig = line + (boom > 0 ? boom.toFixed(2) : k > 0 ? k.toFixed(2) : sent ? 'x' : ''); if (sig === this.sig) return; this.sig = sig;
    this.ui.style.display = line ? 'block' : 'none'; this.ui.classList.toggle('on', boom > 0 || k > 0 || sent); this.ui.firstChild.textContent = line; this.ui.querySelector('i').style.width = `${boom > 0 ? boom * 100 : sent ? 100 : k * 100}%`;
  }
  // for the button (touch.js): what it says, how full its ring is, whether it can be used
  button() {
    const S = this.state; return { k: this.hold / HOLD, off: S !== 'ready' || !this.spot || this.near || this.own || this.old, text: S === 'reload' || S === 'done' ? `READY IN ${Math.ceil(RELOAD - this.t)}` : S !== 'ready' ? 'INBOUND' : this.near ? 'TOO CLOSE' : this.own ? 'FRIENDLIES' : this.old ? 'PROTECTED' : this.hold > 0 ? 'HOLD' : 'AIR SUPPORT' };
  }
}
