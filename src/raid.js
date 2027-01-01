// AMBUSH: three of BANDIT's men, sent in through the drone's camera as the mortars are (airsupport.js). A green ring lies where the crosshair
// points; the button held for two seconds asks for them there. They come up out of the country round it, from where nobody is looking, fight
// for half a minute, break off, and are gone once they are out of sight. As at their posts (bandit.js), nothing harms them, but Corvane's men
// see them, hear them and go for them: them, and not the player.
import { VESARA } from './ruins.js';
import * as THREE from 'three';
import { TOUCH } from './touch.js'; import { padText } from './padkeys.js';
import { buzz } from './haptics.js';
import { Bandit, seek } from './bandit.js';
import { Zone, gridOf } from './airsupport.js';
import { seeThrough } from './physics.js';
import { HALF } from './world.js';

const HOLD = 2, RADIUS = 26, MEN = 3, FIGHT = 30, LONGER = 45, RELOAD = 30, LATE = 45; // seconds to hold; the ring; how many; how long they fight; until the next; and by when they are at it, there or not
const EDGE = HALF - 14; // how far out from the middle of the map they may be
const HEARD = 75; // metres off that their guns bring anybody
const ME = 'REAPER 1', BANDIT = 'BANDIT', GREEN = [0.16, 0.78, 0.36];
const R = Math.random, rnd = (a, b) => a + R() * (b - a), any = (L) => L[(R() * L.length) | 0];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

class Raider extends Bandit {
  constructor(game, i, crew) { super(game, i); this.crew = crew; this.deadly = 2.5; this.pace = 5.6; } // (they came to do harm: more of their rounds tell than of those at the wall)
  put(q) {
    this.post = { x: q.x, y: q.y, z: q.z, yaw: q.yaw, role: 'raid' }; this.orders = { type: 'post' }; this.pos.set(q.x, q.y, q.z); this.lastPos.copy(this.pos); this.vel.set(0, 0, 0); this.yaw = this.yaw0 = q.yaw; this.bodyYaw = undefined; /* (his body goes where he turns: set, it would stay as it is) */ this.yawV = 0;
    this.state = 'combat'; this.foe = this.spot = this.path = this.slide = this.cover = null; this.on = true; this.sat = this.round = false; this.onGround = true; this.stuckT = this.detourT = this.stepT = this.repathT = this.fireCd = this.aimT = this.reloadT = this.burst = this.jams = this.lookT = 0; this.leanF = this.leanR = 0; this.foeT = R() * 0.4; this.weapon.mag = 30; this.shiftT = this.pushT = this.lostT = 0; this.goal = this.via = null; this.from = q;
  }
  fight(dt) { const was = this.shotAt; super.fight(dt); if (this.shotAt !== was) this.crew.din(this); }
}

export class Raid {
  constructor(game) {
    this.g = game; this.state = 'ready'; this.t = 0; this.hold = 0; this.held = false; this.spot = null; this.no = ''; this.script = []; this.near = []; this.at = new THREE.Vector3(); this.war = true; this.scanT = this.dinT = this.goneT = 0; this.down = 0; this.sentAt = -99;
    this.men = Array.from({ length: MEN }, (_, i) => new Raider(game, i, this)); this.team = { members: [] }; for (const m of this.men) m.group = this.team;
    this.zone = new Zone(game, GREEN);
    this.ui = document.createElement('div'); this.ui.className = 'air raid'; this.ui.innerHTML = '<span></span><b><i></i></b>'; game.recon.ui.appendChild(this.ui);
  }
  // from the moment they are on their way until the last of them is gone
  get active() { return this.state === 'move' || this.state === 'fight' || this.state === 'leave'; }
  // mortars called in on the same place, or next to it (their middle): nobody goes in under them
  get shells() { const p = this.g.air.falling; return p && Math.hypot(this.at.x - p.x, this.at.z - p.z) < RADIUS * 2 + 4 ? p : null; }
  say(who, line, secs = 3) { this.g.air.talk(who, line, secs); }

  // ---- the drone's crosshair (recon.js, every frame it is flown; at: the middle of the ring, airsupport.js point) ----
  aim(dt, input, at) {
    const g = this.g, W = g.world; if (this.state !== 'ready') { this.hold = 0; this.held = false; return; }
    this.spot = at;
    this.no = !at ? 'far' : W.friendly(at.x, at.z, RADIUS + 14) ? 'own' : W.below(g.recon.drone.pos) || W.heightAt(at.x, at.z) < 0.2 || W.inWater(at.x, at.z, W.heightAt(at.x, at.z) + 0.2) ? 'way' : '';
    const on = input.down('KeyT') && !this.no; if (on && !this.held) buzz(12);
    this.held = on; this.hold = on ? this.hold + dt : 0;
    if (this.hold >= HOLD) this.request(at);
  }
  request(p) {
    const g = this.g, ways = this.ways(p); this.hold = 0; this.held = false; this.sentAt = g.time; this.t = 0; this.script = []; buzz([40, 50, 70], { pri: 2 });
    this.at.copy(p); this.at.y = g.world.floorAt(p.x, p.z, p.y + 1); this.down = 0; this.state = 'call';
    this.say(ME, `Bandit, this is Reaper 1. Request ambush, grid ${gridOf(p.x, p.z)}. Over.`, 3.4);
    if (!ways) { this.script.push({ t: 3.4, fn: () => { this.say(BANDIT, 'Reaper 1, Bandit. There\'s no way in there for my people. Give me another spot. Over.', 3.6); this.state = 'ready'; } }); return; }
    this.script.push({ t: 3.4, fn: () => { this.say(BANDIT, any(['Reaper 1, Bandit. I have three men close to you. They\'re moving in now. Out.', 'Reaper 1, Bandit. Three men on their way in. Watch your fire. Out.']), 3.6); this.enter(p); } });
  }

  // ---- in and out ----
  // Any of a man standing there seen by whoever is looking at the picture, be it through his own eyes or the drone's
  watched(x, y, z) { return this.shows(x, y + 1.7, z) || this.shows(x, y + 1, z) || this.shows(x, y + 0.3, z); }
  shows(x, y, z) {
    const c = this.g.camera, P = this.g.physics; _a.set(x, y, z); const l = _a.distanceTo(c.position); if (l < 14) return true;
    _b.copy(_a).project(c); if (_b.z > 1 || Math.abs(_b.x) > 1.12 || Math.abs(_b.y) > 1.2) return false;
    _b.copy(_a).sub(c.position).divideScalar(l); return !P.raycast(c.position, _b, l - 0.8, seeThrough) && P.leavesBetween(c.position, _a) < 1;
  }
  // Ground a man can walk over in a line, from there to there
  walk(ax, az, bx, bz) {
    const W = this.g.world, P = this.g.physics, l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 1.5)); let was = W.heightAt(ax, az), shut = 0;
    for (let i = 1; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, y = W.heightAt(x, z); if (Math.abs(y - was) > 1.35 * l / n || W.inWater(x, z, y + 0.1)) return false; if (P.blockedAt(x, z, y + 0.3, 0.35)) { if (++shut > 2) return false; } else shut = 0; was = y; }
    return true;
  }
  // Where they come from. There is always a way: out of the country if it can be, else from as near as it takes (close). Null only out at sea.
  ways(p) { return (this.start = this.country(p) || this.close(p)); }
  // From nearer by, inside the wire if need be: any open ground from which one can walk there. Out of sight and clear of Corvane's men as long
  // as there is such a place; failing that, wherever they can stand.
  close(p) {
    const g = this.g, W = g.world, grid = g.campaign.gridAt(p.x, p.z), pl = g.player.pos, foes = g.bots.filter((b) => b.alive && !b.reserve && b.mode === 'ground' && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 130);
    for (const [room, hid, way] of [[22, true, true], [12, true, true], [12, false, true], [5, true, false], [0, false, false]]) {
      const L = []; for (let i = 0; i < 170; i++) {
        const a = i * 2.39996 + R() * 0.3, r = (way ? 24 : 8) + (i % 17) * 5, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = W.heightAt(x, z);
        if (Math.max(Math.abs(x), Math.abs(z)) > EDGE || y < 0.4 || W.inWater(x, z, y + 0.2) || W.friendly(x, z, 4) || (grid && grid.inside(x, z) ? !grid.open(x, z) : g.physics.blockedAt(x, z, y + 0.3, 0.6)) || W.inFootprint(x, z, 0.6)) continue;
        if (Math.hypot(x - pl.x, z - pl.z) < (way ? 24 : 12) || foes.some((b) => Math.hypot(b.pos.x - x, b.pos.z - z) < room) || (hid && this.watched(x, y, z))) continue;
        L.push({ x, y, z, s: Math.abs(r - 45) + R() * 8 });
      }
      L.sort((u, v) => u.s - v.s); for (const q of L.slice(0, 16)) if ((!way || this.reach(q, p, grid)) && this.stand(q, p, hid)) return q;
    }
    return null;
  }
  // From there to the middle of the ring on foot: over open country, and through the gates and between the walls of a site
  reach(q, p, grid) {
    let ex = p.x, ez = p.z;
    if (grid && !grid.inside(q.x, q.z)) { let k = 1; while (k > 0 && grid.inside(p.x + (q.x - p.x) * (1 - k + 0.02), p.z + (q.z - p.z) * (1 - k + 0.02))) k -= 0.02; ex = p.x + (q.x - p.x) * (1 - k); ez = p.z + (q.z - p.z) * (1 - k); }
    else if (grid) { ex = q.x; ez = q.z; }
    return ((ex === q.x && ez === q.z) || this.walk(q.x, q.z, ex, ez)) && !(grid && !grid.find(ex, ez, p.x, p.z));
  }
  // out in the country, nobody looking, none of Corvane's close by, and with a way in on foot
  country(p) {
    const g = this.g, W = g.world, C = g.campaign, grid = C.gridAt(p.x, p.z), pl = g.player.pos, yard = W.pois.find((q) => q.base && Math.abs(q.x - p.x) < q.half + 16 && Math.abs(q.z - p.z) < q.half + 16), L = [], foes = g.bots.filter((b) => b.alive && !b.reserve && b.mode === 'ground' && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 130);
    const base = yard && C.bases.find((b) => b.poi === yard), gates = base && base.gates.length ? base.gates : null; // (into a fenced place only by a gate: near one, not round the back)
    for (let i = 0; i < 130; i++) {
      const gt = gates && i % 2 ? gates[(i >> 1) % gates.length] : p, a = i * 2.39996 + R() * 0.3, r = gt === p ? 46 + (i % 11) * 5.5 : 20 + (i % 11) * 3, x = gt.x + Math.cos(a) * r, z = gt.z + Math.sin(a) * r; if (Math.max(Math.abs(x), Math.abs(z)) > EDGE) continue; const y = W.heightAt(x, z), far = gates ? Math.min(...gates.map((q) => Math.hypot(q.x - x, q.z - z) + Math.hypot(q.x - p.x, q.z - p.z))) : Math.hypot(x - p.x, z - p.z);
      if (y < 0.4 || Math.hypot(x - p.x, z - p.z) < 40 || W.inWater(x, z, y + 0.2) || W.friendly(x, z, 4) || yard && Math.abs(x - yard.x) < yard.half + 4 && Math.abs(z - yard.z) < yard.half + 4 || g.physics.blockedAt(x, z, y + 0.3, 0.7) || W.inFootprint(x, z, 0.6)) continue;
      const d = Math.hypot(x - pl.x, z - pl.z); if (d < 28 || foes.some((b) => Math.hypot(b.pos.x - x, b.pos.z - z) < 24) || this.watched(x, y, z)) continue;
      const own = Math.cos(Math.atan2(z - p.z, x - p.x) - Math.atan2(pl.z - p.z, pl.x - p.x)); // (not from the player's side if there is another: what is shot back at them would come his way)
      L.push({ x, y, z, s: far + Math.max(0, own) * 70 + R() * 12 + (foes.some((b) => Math.hypot(b.pos.x - x, b.pos.z - z) < 45) ? 18 : 0) });
    }
    L.sort((u, v) => u.s - v.s); let tries = 0;
    for (const q of L) {
      if (++tries > 14) break; if (this.reach(q, p, grid) && this.stand(q, p)) return q;
    }
    return null;
  }
  // the three of them abreast there, none of them where he would be seen
  stand(q, p, hid = true) {
    const g = this.g, yaw = (q.yaw = Math.atan2(q.x - p.x, q.z - p.z)); q.three = [-1, 0, 1].map((i) => { const o = g.campaign.openGround({ x: q.x + Math.cos(yaw) * i * 2.2, z: q.z - Math.sin(yaw) * i * 2.2 }); return { x: o.x, z: o.z, y: g.physics.groundAt(o.x, o.z, g.world.heightAt(o.x, o.z) + 0.8, 0.3), yaw }; });
    return q.three.every((o) => o.y > 0.3 && !(hid && this.watched(o.x, o.y, o.z)));
  }
  enter(p) {
    const g = this.g, q = this.start; this.state = 'move'; this.t = 0; this.near.length = 0; this.scanT = 0; this.met = this.waiting = false; this.team.members = [...this.men]; if (!q.three.every((o) => !this.watched(o.x, o.y, o.z))) this.stand((this.start = this.ways(p) || q), p); // (the picture may have turned that way since)
    const L = this.start.three; this.men.forEach((m, i) => m.put(L[i]));
  }
  // A place to fight from: in the ring, on his side of it, with one of them in sight, and nobody at it yet
  place(m) {
    if (this.state === 'leave') return this.exit(m); const g = this.g, W = g.world, C = g.campaign, T = this.at, grid = C.gridAt(T.x, T.z), L = [], S = this.waiting ? this.shells : null, side = S ? Math.atan2(m.pos.z - S.z, m.pos.x - S.x) : 0; // (S: round the edge of where the rounds fall, on his side of it)
    for (let i = 0; i < 22; i++) {
      const a = S ? side + rnd(-0.9, 0.9) : R() * 6.283, r = S ? RADIUS + rnd(9, 22) : Math.sqrt(R()) * (RADIUS - 3), M = S || T, x = M.x + Math.cos(a) * r, z = M.z + Math.sin(a) * r, y = W.floorAt(x, z, T.y + 1);
      if (grid ? !grid.open(x, z) : g.physics.blockedAt(x, z, y + 0.3, 0.5) || W.inWater(x, z, y + 0.1)) continue; if (this.men.some((o) => o !== m && o.on && o.spot && Math.hypot(o.spot.x - x, o.spot.z - z) < 4)) continue;
      let see = this.near.length ? 24 : 0, close = 0; _a.set(x, y + 1.6, z); for (const b of this.near.slice(0, 6)) { b.chest(_b); const l = _a.distanceTo(_b); if (l < 9) close = 26; if (see && l < 60 && !g.physics.raycast(_a, _c.copy(_b).sub(_a).divideScalar(l || 1), l - 0.4, seeThrough)) see = 0; }
      L.push({ x, z, s: Math.hypot(x - m.pos.x, z - m.pos.z) + see + close });
    }
    L.sort((u, v) => u.s - v.s); for (const q of L.slice(0, 3)) if (!grid || !grid.inside(m.pos.x, m.pos.z) || grid.find(m.pos.x, m.pos.z, q.x, q.z)) return q;
    return { x: m.pos.x, z: m.pos.z };
  }
  // out the way they came, and on into the country behind it if there is any
  exit(m) { const q = m.from, T = this.at, l = Math.hypot(q.x - T.x, q.z - T.z) || 1; for (const f of [55, 35, 18]) { const x = q.x + (q.x - T.x) / l * f, z = q.z + (q.z - T.z) / l * f; if (Math.max(Math.abs(x), Math.abs(z)) < EDGE && this.walk(q.x, q.z, x, z)) { m.via = { x, z }; break; } } return { x: q.x, z: q.z }; }

  // ---- what bandit.js asks of whoever leads the man ----
  contact() { const first = !this.met; this.met = true; if (first && this.state === 'move') { this.say(BANDIT, any(['Contact! Opening fire!', 'We have eyes on them. Push up!', 'They\'ve seen us. Keep moving!']), 2.2); } }
  greet() { /* not now */ }
  begin() { this.state = 'fight'; this.t = 0; this.say(BANDIT, any(['In position. Engaging!', 'We\'re in. Hit them!']), 2.2); }
  // Everybody in earshot turns on them, or goes to see
  din(m) {
    const g = this.g; if (g.time < this.dinT) return; this.dinT = g.time + 0.5; const far = HEARD * (g.wx ? Math.max(0.75, g.wx.hear) : 1);
    for (const b of g.bots) {
      if (!b.alive || b.reserve || b.mode !== 'ground' || b.deck || b.grab || !b.group || b.state === 'combat' || b.flashT > 0 || g.world.earshot(b.pos, m.pos) > far) continue;
      b.duckT = Math.max(b.duckT, 0.2 + R() * 0.5); b.engage(_c.set(m.pos.x + rnd(-4, 4), m.pos.y, m.pos.z + rnd(-4, 4))); b.called = true; b.lostFoe = true;
    }
  }
  // one of them an enemy can see and shoot at (soldier.js)
  target(b) { return this.active && Math.hypot(b.pos.x - this.at.x, b.pos.z - this.at.z) < 150 ? seek(this.g, this.men, b) : null; }
  killed(b, by) { if (by && this.men.includes(by)) this.down++; }
  reset() { for (const m of this.men) m.away(); this.team.members = []; this.state = 'ready'; this.script = []; this.t = this.hold = 0; this.held = false; }

  update(dt) {
    const g = this.g; this.t += dt;
    for (const e of this.script.filter((q) => q.t <= this.t)) { this.script.splice(this.script.indexOf(e), 1); e.fn(); }
    if (this.active) {
      const T = this.at, pl = g.player; if (Math.hypot(pl.pos.x - T.x, pl.pos.z - T.z) > 420) { this.reset(); this.state = 'reload'; }
      if ((this.scanT -= dt) <= 0) { this.scanT = 0.4; this.near = g.bots.filter((b) => b.alive && b.mode === 'ground' && !b.reserve && !b.grab && (Math.hypot(b.pos.x - T.x, b.pos.z - T.z) < RADIUS + 34 || this.men.some((m) => m.on && b.pos.distanceToSquared(m.pos) < 45 * 45))).sort((a, b) => Math.hypot(a.pos.x - T.x, a.pos.z - T.z) - Math.hypot(b.pos.x - T.x, b.pos.z - T.z)); }
      const out = this.state === 'leave', wait = !out && !!this.shells;
      if (wait !== !!this.waiting) { this.waiting = wait; for (const m of this.men) m.spot = m.path = m.goal = null; if (wait) this.say(BANDIT, 'We hear the call. My men hold short until the last round is in.', 3); }
      if (wait) this.t -= dt; // (their time does not run meanwhile)
      for (const m of this.men) {
        if (!m.on) continue; const far = m.spot ? Math.hypot(m.spot.x - m.pos.x, m.spot.z - m.pos.z) : 9; m.shiftT -= dt; m.pushT -= dt; const inside = Math.hypot(m.pos.x - T.x, m.pos.z - T.z) < RADIUS;
        if (out) { m.foe = null; m.foeT = 1; if (far < 1.5 && m.via) { m.spot = m.via; m.via = null; } }
        else if (m.goal) { if (m.shiftT <= 0) { m.spot = m.goal; m.goal = null; m.pushT = inside ? rnd(2, 4) : rnd(6, 9); } } // (and on)
        else if (m.foe && far > 3 && m.pushT <= 0 && m.foe.pos.distanceTo(m.pos) < 48) { m.goal = m.spot; m.spot = { x: m.pos.x, z: m.pos.z }; m.shiftT = inside ? rnd(3, 5) : rnd(1.2, 2); } // somebody to deal with on the way: he stops, a burst or two, and on
        else if (far < 1 && m.shiftT <= 0) { if (m.shiftT < -rnd(5, 9) || !m.foe && m.shiftT < -2) { m.spot = null; m.shiftT = 0; } }
        if (this.state === 'move' && inside && !wait && (m.foe || far < 1)) this.begin();
        m.update(dt);
      }
      if (this.state === 'move' && this.t > LATE) this.begin();
      if (this.state === 'fight' && this.t >= (this.g.campaign.done(VESARA, 'hold') ? LONGER : FIGHT)) { this.state = 'leave'; this.t = 0; this.goneT = 0; for (const m of this.men) { m.spot = m.path = m.foe = m.via = m.goal = null; } this.say(BANDIT, any(['That\'s our time. Breaking contact, pulling back.', 'Breaking off. Everybody out, now!']), 2.6); }
      if (out && (this.goneT -= dt) <= 0) {
        this.goneT = 0.25; for (const m of this.men) if (m.on) { m.lostT = this.t > 4 && Math.hypot(m.pos.x - T.x, m.pos.z - T.z) > (this.t > 30 ? 0 : 34) && !this.watched(m.pos.x, m.pos.y, m.pos.z) ? m.lostT + 1 : 0; if (m.lostT < 4 && this.t < 80) continue; // (a whole second out of sight)
          m.away(); this.team.members = this.team.members.filter((o) => o !== m); }
        if (!this.men.some((m) => m.on)) { this.state = 'reload'; this.t = 0; const n = this.down; this.script = [{ t: 0.6, fn: () => this.say(BANDIT, `Reaper 1, Bandit. My people are clear. ${n > 1 ? `${n} enemy down` : n ? 'One enemy down' : !this.met ? 'Nobody there to fight' : 'No kills, but they know we were there'}. Out.`, 3.2) }]; }
      }
    }
    if (this.state === 'reload' && this.t > RELOAD) this.state = 'ready';
    this.draw();
  }

  // ---- what is seen of it ----
  draw() {
    const g = this.g, fly = g.recon.drone.on, S = this.state, k = this.hold / HOLD; this.zone.show(fly && S === 'ready' && this.held && !!this.spot, k, 0.55 + 0.45 * Math.min(1, k * 5)); if (this.zone.m.visible) this.zone.lay(this.spot);
    // (nothing on the screen says how they are getting on: BANDIT does, on the radio)
    const sent = g.time - this.sentAt < 1.6, line = !fly ? '' : sent ? 'Request sent' : S !== 'ready' ? '' : k > 0 ? 'Requesting ambush · keep holding' : TOUCH ? '' : this.no === 'own' ? 'Ambush: friendly forces there' : this.no === 'way' ? 'Ambush: no way in on foot' : this.spot && !this.no ? padText('Hold T for an ambush') : '';
    const sig = line + (k > 0 ? k.toFixed(2) : sent ? 'x' : ''); if (sig === this.sig) return; this.sig = sig;
    this.ui.style.display = line ? 'block' : 'none'; this.ui.classList.toggle('on', k > 0 || sent); this.ui.firstChild.textContent = line; this.ui.querySelector('i').style.width = `${sent ? 100 : k * 100}%`;
  }
  // for the button (touch.js)
  button() {
    const S = this.state; return { k: this.hold / HOLD, off: S !== 'ready' || !!this.no, text: S === 'reload' ? `READY IN ${Math.max(1, Math.ceil(RELOAD - this.t))}` : S === 'call' || S === 'move' ? 'MOVING IN' : S === 'fight' ? 'ENGAGED' : S === 'leave' ? 'PULLING OUT' : this.no === 'own' ? 'FRIENDLIES' : this.no === 'way' ? 'NO WAY IN' : this.hold > 0 ? 'HOLD' : 'AMBUSH' };
  }
}