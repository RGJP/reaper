// What is said over the radio as the operation goes on: a few words on coming near a site, when something big is done there, and
// when it is over (story.js net). One line at a time, at the pace of men talking. Nobody chats in a fight, over an open map or
// a page being read, or with the drone up: it waits, and what has waited too long is not said any more.
import { HANDLER, BANDIT, site } from './story.js';
import { MATE } from './mate.js';

const STALE = { go: 30, done: 1e9 }, NEAR = 120; // (s; an objective's own: 90)
export class Radio {
  constructor(game, campaign) { this.g = game; this.c = campaign; this.list = []; this.wait = 0; this.idle = 0; this.n = 0; }
  // key: go, done, or the objective. after: seconds until the first word
  play(base, key, after) {
    const L = ((site(base.name) || {}).net || {})[key]; if (!L) return;
    const WHO = { 2: MATE, R: MATE, A: HANDLER, B: BANDIT }; // (Reaper Two is always on the net: out of sight only while the player is dead or under his parachute)
    if (!this.list.length) { this.wait = after; this.idle = 0; } else if (key === 'done') this.list = this.list.filter((q) => q.key !== 'go');
    for (const [who, line] of L) this.list.push({ key, who: WHO[who], line });
  }
  // Coming near a site not taken yet, on foot or on wheels (by parachute: once he is down): once for each, for good.
  near(base, d) {
    const S = this.c.save, pl = this.g.player; if (base.won || d > base.poi.half + NEAR || pl.chute || (pl.riding && pl.ride.heli) || (S.heard || (S.heard = [])).includes(base.name)) return;
    S.heard.push(base.name); this.play(base, 'go', 5);
  }
  update(dt) {
    const g = this.g, C = this.c, pl = g.player; if (++this.n % 30 === 0 && pl.alive && !(g.tutorial && g.tutorial.on)) { const b = C.bases.reduce((a, q) => (C.dist(q) - q.poi.half < C.dist(a) - a.poi.half ? q : a)); if (!this.list.length) this.near(b, C.dist(b)); } // (the nearest: some lie side by side)
    if (!this.list.length) return;
    if (!pl.alive) { this.list.length = 0; return; }
    if (C.cardT > 0 || g.hud.mapOpen || g.recon.busy || pl.chute || C.fighting || g.time < g.air.free || g.air.wait.length) { // (nor over a call to BANDIT)
      this.wait = Math.max(this.wait, 1.5); this.idle += dt; this.list = this.list.filter((q) => this.idle < (STALE[q.key] || 90)); return; }
    if ((this.wait -= dt) > 0) return;
    const q = this.list.shift(), secs = Math.min(6.5, 1.7 + q.line.split(' ').length * 0.27); this.idle = 0;
    g.hud.friend(q.who, q.line, secs, 1); this.wait = secs + 0.3; this.until = g.time + secs;
  }
}