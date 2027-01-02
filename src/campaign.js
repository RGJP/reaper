// The open-world campaign: garrisons and patrols, what each group of soldiers knows, base
// objectives (one site after another, in the order of the story), vehicles, explosives, where the
// player is put down and the saved progress.
import { stir } from './places.js';
import { Lamps, glow, LIGHT_MATS } from './lamps.js';
import { Lights } from './lights.js';
import { Alarms, CUT_TIME } from './alarms.js';
import { Radio } from './radio.js';
import { AirDefence } from './airdefence.js';
import { Helicopter } from './heli.js';
import { Overflight } from './overflight.js';
import { tend } from './hulk.js';
import * as THREE from 'three';
import { GRENADES, caseGeo } from './weapons.js';
import { shatter } from './debris.js';
import { Heat } from './heat.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
import { HALF } from './world.js';
import { Soldier, DIFFICULTY } from './soldier.js';
import { NavGrid } from './nav.js';
import { Car } from './vehicle.js';
import { makeC4, SET } from './gear.js';
import { Charges, C4S } from './charges.js';
import { buzz } from './haptics.js';
import { Traffic } from './traffic.js';
import { Prisoners } from './prisoners.js';
import { TAPS } from './healanim.js';
import { KIT } from './gear.js';
import { Searchlights } from './airbase.js';
import { OP, HANDLER, CHAIN, INTRO, site, label, lines } from './story.js';
import { TOP, below, built, inDen, parted } from './hollow.js';
import * as NR from './nereid.js';
import * as SK from './shrike.js';
import { SIZE } from './character.js';
import { seeThrough, slim } from './physics.js';
import { clamp } from './util.js';
import { PAD, glyphs, padKeys, padText, fingers } from './padkeys.js';
import { PHONE } from './perf.js';
import { dress } from './surface.js';
import { REDWATER } from './pit.js';

const KEY = 'reaper-save';
const SLEEP = 260;     // metres beyond which soldiers stop thinking
const REINFORCE = 5;   // soldiers in a response team

// cutting a padlock: when each sound comes (s), and how loud; the snap is the end of it
const CUT = [[0.3, 'bite', 0.8], [0.95, 'bite', 0.6], [1.45, 'strain', 0.8], [2.05, 'strain', 1]];
export function loadSave() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* unreadable: start afresh */ }
  if (!s || typeof s !== 'object' || Array.isArray(s) || !(s.seed > 0)) s = { seed: (Math.random() * 1e9) | 1, cleared: [], kills: 0, deaths: 0, time: 0 };
  // Valid JSON is not yet a valid save (an old version, a hand-edited or half-written one): a field of the wrong
  // kind would stop the game starting at all, for good, until the browser's data was cleared. Each is checked.
  const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : d);
  const names = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  s.cleared = names(s.cleared); s.done = names(s.done); s.again = names(s.again); s.redo = names(s.redo); s.heard = names(s.heard);
  { const now = (n) => n.replace(/^Redwater Pit\b/, REDWATER); for (const k of ['cleared', 'done', 'again', 'heard']) s[k] = s[k].map(now); if (typeof s.active === 'string') s.active = now(s.active); } // (what the mine was called at first)
  s.kills = num(s.kills, 0, 1e7, 0); s.prisoners = num(s.prisoners, 0, 1e7, 0); s.deaths = num(s.deaths, 0, 1e7, 0); s.time = num(s.time, 0, 1e9, 0);
  if (!(typeof s.clock === 'number' && s.clock >= 0 && s.clock < 24)) delete s.clock; // (the sky takes its default hour)
  { const w = s.wx, ok = ['clear', 'overcast', 'rain']; if (!(w && ok.includes(w.is) && ok.includes(w.was) && w.t >= 0 && w.left > 0 && w.left < 900)) delete s.wx; } // (the changing weather starts over, clear)
  if (typeof s.active !== 'string') s.active = CHAIN.find((n) => !s.cleared.includes(n)) || ''; // (the first one is given; after that he picks)
  delete s.aar; delete s.op; // (reports kept by older versions)
  if (!obj(s.kit)) delete s.kit;
  return s;
}
export function clearSave() { try { localStorage.removeItem(KEY); } catch (e) { /* blocked */ } }

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _f = new THREE.Vector3();
const div = (cls, parent, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; parent.appendChild(e); return e; };
const style = (e, k, v) => { const c = e._c || (e._c = {}); if (c[k] !== v) { c[k] = v; e.style[k] = v; } };
const html = (e, v) => { if (e._h !== v) { e._h = v; e.innerHTML = v; } };

const BEGIN = { x: -737, z: -76 }; // where a campaign starts: south of the first site, near the west coast (chosen on the map)
// what stays BANDIT's once it has been taken, until the player asks for the mission again: the sites at sea, and the old city
const kept = (b) => !!(b.poi.sea || b.poi.stays);
const FEWER = 0.2; // (not on the oil rigs, where every man is counted out by hand: oilrig.js) so much of each garrison was taken away again: there were too many

// Soldiers who share a radio net: a base's garrison, or one patrol.
class Group {
  constructor(campaign, base = null) {
    this.c = campaign; this.base = base; this.members = [];
    this.hot = false; this.hotSince = 0; this.seenAt = -99; this.searchUntil = -1; this.waryUntil = -1; this.sirenAt = -999;
    this.at = new THREE.Vector3(); this.wipedAt = 0;
  }
  // one of them has eyes on the player
  saw() { const g = this.c.g, v = g.player.vel; this.seenAt = g.time; this.at.copy(g.player.pos); if (Math.hypot(v.x, v.z) > 1) this.went = Math.atan2(v.z, v.x); }
  // Whether he may leave where he is: someone else must be firing, or none can see the player; never more than a third at once.
  mayMove(b) {
    const t = this.c.g.time; let n = 0, moving = 0, cover = false;
    for (const m of this.members) { if (!m.alive || m.state !== 'combat') continue; n++; if (m === b) continue; if (Math.hypot(m.vel.x, m.vel.z) > 2.5) moving++; else if (m.visible || t - (m.sawAt ?? -99) < 4) cover = true; }
    return moving < Math.max(1, Math.ceil(n / 3)) && (cover || n < 2 || t - this.seenAt > 4);
  }
  // Who does what. The men who can see him, or are nearest, keep him busy from where they are; one or two of the rest go
  // round. With half of them down the others lose heart: they stay behind cover and wait for help.
  tactics(t) {
    if (this === this.c.response || t < (this.tacT || 0)) return; this.tacT = t + 1.2; // (the men sent to help come straight for him, all together)
    const men = this.members.filter((m) => m.alive && !m.reserve && m.state === 'combat' && m.pos.distanceTo(this.at) < 90), fit = men.filter((m) => m.orders.type !== 'tower' && !m.den && !m.marksman && m.role !== 'heavy' && !m.hurtBack);
    const lost = this.members.filter((m) => !m.alive && m.diedAt !== undefined && m.diedAt > this.hotSince - 5).length, was = this.shaken;
    this.shaken = lost >= 2 && lost >= men.length && this !== this.c.response;
    if (this.shaken && !was) { const m = men.find((q) => q.orders.type !== 'tower'); if (m) m.shout(['Fall back! Hold here!', 'We\'re losing men! Stay down!', 'Hold until help gets here!'], true); }
    this.flanking = men.some((m) => m.job === 'flank');
    for (const m of men) if (m.job !== 'flank') m.job = 'fix';
    if (this.shaken || this.flanking || men.length < 3 || !fit.length || t - this.hotSince < 4 || t < (this.flankAt || 0)) return;
    this.flankAt = t + 14 + Math.random() * 8; this.flankN = (this.flankN || 0) + 1;
    // those already furthest round to a side go further round that side
    let mx = 0, mz = 0; for (const m of men) { mx += m.pos.x - this.at.x; mz += m.pos.z - this.at.z; }
    const a0 = Math.atan2(mz, mx), off = (m) => { const a = Math.atan2(m.pos.z - this.at.z, m.pos.x - this.at.x) - a0; return Math.atan2(Math.sin(a), Math.cos(a)); };
    const by = fit.filter((m) => !m.visible || men.length > 3).map((m) => [m, off(m)]).sort((p, q) => Math.abs(q[1]) - Math.abs(p[1])), sides = new Set();
    for (const [m, a] of by) { const s = a < 0 ? -1 : 1; if (sides.has(s) || sides.size >= Math.floor(men.length / 3)) continue; sides.add(s); m.job = 'flank'; m.jobSide = s; }
    this.flanking = sides.size > 0;
  }
  // A search: the ground round where he was lost shared out, starting with the way he was going.
  sectorFor(b) {
    if (this === this.c.response) return null;
    const men = this.members.filter((m) => m.alive && !m.reserve && m.orders && m.orders.type !== 'tower'), i = men.indexOf(b); if (i < 0 || men.length < 2) return null;
    const w = Math.PI * 2 / Math.min(6, men.length), k = i % 6; return { a: (this.went ?? 0) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * w, w };
  }
  // ...and has got the word out
  contact(p, by) {
    if (this.c.g.player.cloak) return;
    const t = this.c.g.time;
    if (!this.hot) { this.hot = true; this.hotSince = t; }
    this.seenAt = t; this.at.copy(p);
    for (const b of this.c.g.bots) {
      if (!b.alive || b === by) continue;
      const near = Math.hypot(b.pos.x - by.pos.x, b.pos.z - by.pos.z);
      if (b.group === this ? near < 85 : this.c.g.world.earshot(b.pos, by.pos) < 35) { b.engage(p); b.group.hot = true; b.group.seenAt = t; b.group.at.copy(p); if (b.group !== this) b.group.hotSince = t; }
    }
  }
  search(p) {
    const t = this.c.g.time;
    if (this.hot) return;
    this.searchUntil = t + 38; this.at.copy(p);
    for (const b of this.members) if (b.alive && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 60) b.startSearch(p);
  }
  // A body turns up. The man who found it calls it in and looks round the spot himself; the rest
  // stay on their posts, on edge. Nobody walks off their post to go and stare at it.
  bodyFound(b, by) {
    const t = this.c.g.time;
    this.waryUntil = Math.max(this.waryUntil, t + 180);
    if (this.hot) return;
    const ch = this.check;
    if (ch && ch.by === by) by.checking = false;
    this.check = null; this.radioAt = Math.max(this.radioAt ?? 0, t + 60);
    by.searchAlone(b.pos, 35 + Math.random() * 15, 10);
  }
  update(t, dt) {
    this.radio(t);
    // dived a few metres down: contact is broken there and then, and they are left searching the shore
    const pl = this.c.g.player;
    if (pl.alive && pl.under && pl.level - pl.pos.y > 2.5) {
      const men = this.members.filter((b) => b.alive && b.state === 'combat');
      if (this.hot || men.length) {
        this.hot = false; this.flanking = this.shaken = false; this.searchUntil = t + 35; this.at.copy(pl.pos);
        for (const b of men) b.loseHim(this.at);
        const m = men.find((b) => !b.reserve); if (m) m.shout(['He\'s gone under! I\'ve lost him!', 'He dived! Watch the water!', 'Lost him in the water!'], true);
      }
    }
    if (this.hot) {
      let any = false;
      for (const b of this.members) if (b.alive) { any = true; if (b.state === 'combat' && !b.visible) b.point.lerp(this.at, 1 - Math.exp(-3 * dt)); }
      if (!any) { this.hot = false; return; }
      this.tactics(t);
      if (this.base && t - this.hotSince > 6 && t - this.sirenAt > 150 && t - this.seenAt < 4 && this.c.alarms.canSound(this.base)) { this.sirenAt = t; this.c.siren(this); }
      if (t - this.seenAt > 9) { // lost them
        this.hot = false; this.flanking = this.shaken = false; this.searchUntil = t + 35;
        for (const b of this.members) if (b.alive && b.state === 'combat') b.startSearch(this.at);
      }
    } else if (this.searchUntil > 0 && t > this.searchUntil) {
      this.searchUntil = -1; this.waryUntil = t + 60;
      for (const b of this.members) if (b.alive && b.state !== 'combat') b.stand();
    }
  }
  // Radio checks. Every minute or so the base's net calls round; a man who has been quietly dropped
  // does not answer. After a couple of tries someone is sent to where he was last, and what that man
  // finds decides what happens: a body (the base goes on a hunt), or nothing at all (everyone gets
  // jumpy, and if it happens again they turn the place over). Hidden bodies buy time; they never
  // quite make the man come back.
  radio(t) {
    if (!this.base || this.base.cleared) return;
    const live = this.members.filter((m) => m.alive && !m.reserve);
    if (this.radioAt === undefined) this.radioAt = t + 50 + Math.random() * 40;
    if (!live.length) { this.check = null; return; }
    if (this.hot || (this.searchUntil > 0 && t < this.searchUntil)) { this.check = null; this.radioAt = Math.max(this.radioAt, t + 40); return; }
    const ch = this.check;
    if (ch) {
      const s = ch.by;
      if (ch.stage === 0 && t > ch.t) { ch.stage = 1; ch.t = t + 3.5; }
      else if (ch.stage === 1 && t > ch.t) {
        ch.stage = 2; ch.t = t + 3;
        // the closest man still on his feet goes to look
        let best = null, bd = 1e9;
        for (const m of live) { if (m.state !== 'calm' || m.yields || m.orders.type === 'tower') continue; const d = m.pos.distanceTo(ch.at); if (d < bd) { bd = d; best = m; } }
        if (!best) { this.check = null; this.waryUntil = t + 90; return; }
        ch.by = best;
      } else if (ch.stage === 2 && t > ch.t) {
        if (!s || !s.alive) { this.check = null; this.radioAt = t + 25; return; } // the checker went quiet too: the next call will pick that up
        ch.stage = 3; ch.t = t; s.investigate(ch.at, 0.6); s.checking = true; s.stateT = 0;
      } else if (ch.stage === 3) {
        if (!s || !s.alive) { this.check = null; this.radioAt = t + 25; return; }
        if (s.state === 'search' || this.searchUntil > 0) { s.checking = false; this.check = null; return; } // he found the body (see bodyFound)
        // there and back again without finding anything
        if (s.state === 'calm' || t - ch.t > 45) {
          s.checking = false;
          for (const m of ch.missing) m.missed = true;
          this.misses = (this.misses || 0) + 1;
          if (this.misses >= 2) { // still the one man: he has a proper look round while the rest keep their eyes open
            s.searchAlone(ch.at, 40 + Math.random() * 15, 12); this.waryUntil = t + 180;
          } else this.waryUntil = t + 150;
          this.check = null; this.radioAt = t + 60 + Math.random() * 30;
        }
      }
      return;
    }
    if (t < this.radioAt) return;
    this.radioAt = t + 70 + Math.random() * 40;
    const missing = this.members.filter((m) => !m.alive && !m.reserve && !m.missed && !m.found && m.diedAt !== undefined);
    if (!missing.length) return;
    const first = missing[0];
    this.check = { stage: 0, t: t + 2, missing, at: (first.postAt || first.deathPos || first.pos).clone(), by: null };
  }
  get state() { return this.hot ? 3 : this.searchUntil > 0 ? 2 : this.members.some((b) => b.alive && (b.state === 'suspect' || b.state === 'combat')) ? 1 : 0; }
}

const UPWARD = new THREE.Vector3(0, 1, 0), _splash = new THREE.Vector3(), _arcP = new THREE.Vector3(), _arcV = new THREE.Vector3(), _arcD = new THREE.Vector3(), _fwd = new THREE.Vector3(0, 0, 1);
const ARC = 140; // dots in the coin's arc
const LURE = { range: 22 }; // how far a spent case landing is heard
const FUSE = 9; // seconds from a charge being set to its going off

// what is being done, said as it is being done: "Copy the radio keys" becomes "Copying the radio keys"
const ING = { Copy: 'Copying', Download: 'Downloading', Cut: 'Cutting', Set: 'Setting', Rest: 'Resting', Free: 'Freeing', Destroy: 'Destroying', Plant: 'Planting', Hack: 'Hacking' };
function doing(label) {
  const [w, ...rest] = String(label).split(' ');
  const v = ING[w] || (/[^aeiou]e$/.test(w) ? w.slice(0, -1) + 'ing' : w + 'ing');
  return [v, ...rest].join(' ');
}

const _sight = new THREE.Vector3(), _sightD = new THREE.Vector3();

export class Campaign {
  constructor(game, save) {
    this.g = game; this.save = save;
    this.bodies = []; this.groups = []; this.burning = []; this.frags = []; this.charges = []; this.chain = [];
    this.pathBudget = 2; this.tokens = new Map();
    const W = game.world;
    // (in the order the opening mission goes by; the player takes them as he likes)
    this.bases = W.pois.filter((p) => p.base).map((p) => p.base).sort((a, b) => CHAIN.indexOf(a.poi.name) - CHAIN.indexOf(b.poi.name));
    for (const b of this.bases) {
      b.name = b.poi.name; b.won = save.cleared.includes(b.name); b.cleared = false; // won: taken once, for the operation. cleared: nobody there now (see reset)
      // an oil rig that has been taken stays taken, also when the game is opened again: the friendly forces are on it (bandit.js). again: he has asked to play it once more, and it is Corvane's until he has
      b.again = b.won && kept(b) && save.again.includes(b.name); if (b.won && kept(b) && !b.again) { b.cleared = true; for (const t of b.tasks) t.done = true; }
      const s = site(b.name);
      for (const t of b.tasks) { t.label = label(b.name, t.kind) || t.label; const first = s && s.after && s.after[t.kind]; if (first) t.after = b.tasks.find((x) => x.kind === first); }
      // single objectives already done at a site not finished yet stay done; one that was taken has been taken back by now
      if (save.redo.includes(b.name)) this.forget(b); // (asked to start over, and the game shut before it could: now it does)
      this.fromSave(b);
    }
    // (a bunker has a second storey to find one's way in: its own rooms, the ramp and the yard; soldier.js heading goes from the one to the other)
    this.grids = this.bases.map((b) => { b.grid = new NavGrid(W, game.physics, b.poi); if (b.poi.deep) b.grid.low = new NavGrid(W, game.physics, b.poi, (x, z) => W.floorAt(x, z, -99)); if (b.poi.lab) b.grid.levels = []; if (b.poi.ship) { b.grid.levels = []; b.grid.ship = true; } return b.grid; });
    const posts = W.pois.filter((p) => p.cp); for (const p of posts) this.grids.push(new NavGrid(W, game.physics, p)); // (the friendly posts': outpost.js)
    game.loot.stockC4(this.grids, [...this.bases.map((b) => b.poi), ...posts]);
    this.camps = W.pois.filter((p) => p.type === 'camp'); this.fires = [...this.camps, ...W.pois.filter((p) => p.cp).map((p) => ({ ...p.cp.fire, cp: true }))]; // (where one can rest)
    this.hold = 0; this.saveT = 0;
    this.garrison();
    this.spawnVehicles();
    this.prisoners = new Prisoners(game, this);
    this.traffic = new Traffic(game, this, () => this.squad(), save.seed || 1);
    this.fragGeo = new THREE.SphereGeometry(0.07, 8, 6); this.fragMat = dress(new THREE.MeshLambertMaterial({ color: '#3d4630' }), 'paint', { tile: 0.3 });

    // a spent case to throw, and the dotted arc that shows where it would land
    this.caseMat = new THREE.MeshStandardMaterial({ color: '#c79a45', metalness: 0.8, roughness: 0.32 });
    const glow = document.createElement('canvas'); glow.width = glow.height = 64;
    const gx = glow.getContext('2d'), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,214,90,1)'); gr.addColorStop(0.3, 'rgba(255,150,20,0.8)'); gr.addColorStop(1, 'rgba(255,120,0,0)');
    gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(glow), shine = { map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false };
    this.glowMat = new THREE.SpriteMaterial(shine)
    // a bright dot with a dark rim stands out against sky and ground alike
    const dot = document.createElement('canvas'); dot.width = dot.height = 32;
    const dx = dot.getContext('2d');
    for (const [r, col] of [[15, 'rgba(20,14,4,0.85)'], [11, '#ffd257']]) { dx.fillStyle = col; dx.beginPath(); dx.arc(16, 16, r, 0, 7); dx.fill(); }
    // the throw arc: one thin, crisp line of constant width on screen (a plain GL line is a single device
    // pixel, too faint on a phone), over a soft dark edge so it reads against sky and sand alike
    this.arcPts = new Float32Array((ARC + 1) * 3);
    this.arcSeg = new LineSegmentsGeometry(); this.arcSeg.setPositions(new Float32Array(ARC * 6));
    const lineMat = (color, linewidth, opacity) => { const m = new LineMaterial({ color, linewidth, transparent: true, opacity, depthWrite: false, depthTest: false }); m.fog = false; m.toneMapped = false; return m; };
    this.arcMats = [lineMat('#14100a', 4, 0.35), lineMat('#ffd257', 2, 0.95)];
    this.arc = new THREE.Group();
    this.arcMats.forEach((m, k) => { const l = new LineSegments2(this.arcSeg, m); l.renderOrder = 5 + k * 0.1; l.frustumCulled = false; this.arc.add(l); });
    this.ringGeo = new THREE.RingGeometry(0.26, 0.3, 64);
    this.ringMat = new THREE.MeshBasicMaterial({ color: '#ffd257', transparent: true, opacity: 0.9, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false });
    this.arcEnd = new THREE.Mesh(this.ringGeo, this.ringMat);
    this.arcEnd.renderOrder = 5;
    for (const o of [this.arc, this.arcEnd]) { o.frustumCulled = false; o.visible = false; game.scene.add(o); }

    const hud = document.getElementById('hud');
    this.panel = div('objective', hud); this.alertEl = div('alert', hud);
    this.cardEl = div('card', hud); this.cardT = 0; this.cardKey = '';
    this.pins = []; for (let i = 0; i < 6; i++) this.pins.push(div('pin', hud, '<i></i><span></span>'));
    this.tick = 0;
  }

  // ---------------- soldiers ----------------
  squad() { const gr = new Group(this); this.groups.push(gr); return gr; }
  recruit(role) { const s = new Soldier(this.g, role); this.g.bots.push(s); return s; }

  garrison() {
    const g = this.g, rng = g.rng;
    for (const b of this.bases) {
      const group = (b.group = new Group(this, b)); this.groups.push(group);
      const small = b.poi.half < 28, add = (role, at, orders) => { const s = this.recruit(role); s.slot = { at, orders }; s.group = group; group.members.push(s); return s; };
      let guards = 0; const big = b.air || b.poi.sea || b.poi.deep || b.mine || b.poi.ruins, most = big ? 99 : small ? 4 : 7; b.qrf = [];
      // (a hut may have been built over a corner of a patrol's round: that corner is moved to the nearest open ground)
      b.loops = b.loops.map((loop) => loop.map((q) => this.openGround(q)));
      // a fifth of them stay away (FEWER), alike from the towers, the rounds and the posts; never the commander, his detail, the heavy or those on call
      const loops = b.loops.slice(0, b.poi.kind === 'rig' ? 9 : b.poi.ruins ? 4 : big ? 3 : small ? 1 : 2), is = (r) => b.posts.filter((p) => p.role === r).length, towers = is('sniper'), walkers = loops.length * 2 + (small ? 1 : 0), stand = Math.min(most, b.posts.length - towers - is('perch') - is('detail') - is('qrf'));
      const all = towers + walkers + stand + is('perch') + is('detail') + is('qrf') + (b.boss ? (b.tasks.some((t) => t.kind === 'boss') ? 1 : 0) + (!small && !b.air ? 1 : 0) : 0), few = b.poi.sea ? 0 : FEWER, fromTowers = Math.round(towers * few), fromRounds = b.poi.sea ? loops.length : Math.min(loops.length, Math.round(walkers * few));
      const pick = (n, out) => new Set(Array.from({ length: Math.max(0, out) }, (_, i) => Math.floor(((i + 0.5) * n) / out))), noTower = pick(towers, fromTowers), noPost = pick(stand, all - Math.round(all * (1 - few)) - fromTowers - fromRounds); let nth = 0;
      for (const p of b.posts) {
        if (p.role === 'sniper' && noTower.has(nth++)) continue;
        if (p.role === 'sniper') add('sniper', p, { type: 'tower', x: p.x, y: p.y, z: p.z, yaw: p.yaw, sweep: p.sweep, beat: p.beat });
        else if (p.role === 'perch') add('rifle', p, { type: 'tower', x: p.x, y: p.y, z: p.z, yaw: p.yaw, sweep: p.sweep }); // (on a landing: he does not leave it)
      else if (p.role === 'detail') add('rifle', p, { type: 'post', x: p.x, y: p.y, z: p.z, yaw: p.yaw, sweep: p.sweep }); // (the commander's own men)
        else if (p.role === 'qrf') b.qrf.push(add(b.qrf.length === 2 ? 'heavy' : 'rifle', p, { type: 'post', x: p.x, z: p.z, yaw: p.yaw, sweep: p.sweep }));
        else if (guards++ < most && !noPost.has(guards - 1)) add(p.role === 'hazmat' ? 'hazmat' : guards % 4 === 3 ? 'scout' : 'rifle', p, { type: 'post', x: p.x, y: p.y, z: p.z, yaw: p.yaw, sweep: p.sweep });
      }
      // a pair inside the wire, a pair walking round the outside
      for (const loop of loops) {
        let lead = null; const alone = loops.indexOf(loop) >= loops.length - fromRounds;
        for (let i = 0; i < (alone ? 1 : 2); i++) {
          const at = loop[0], s = add(i ? 'scout' : 'rifle', this.openGround({ x: at.x - i * 1.8, y: at.y, z: at.z, yaw: 0 }), { type: 'patrol', points: loop, i: 1, lead, place: i });
          if (!i) lead = s;
        }
      }
      if (small) { const at = b.loops[1][0]; add('rifle', { ...at, yaw: 0 }, { type: 'patrol', points: b.loops[1], i: 1 }); }
      if (b.boss) {
        if (b.tasks.some((t) => t.kind === 'boss')) { const B = b.boss, c = b.commander = add('boss', B, B.round ? { type: 'patrol', points: B.round, i: 1 } : { type: 'post', x: B.x, y: B.y, z: B.z, yaw: B.yaw }); if (B.alive) { c.wanted = true; c.den = { area: B.area, hard: true, post: { type: 'post', x: B.x, y: B.y, z: B.z, yaw: B.yaw, sweep: 0.8 } }; } /* (to be taken alive, and he keeps to his room) */ const who = site(b.name) && site(b.name).chief; if (who) { b.commander.name = who; b.commander.callsign = who.split(' ').pop(); } b.commander.gone = b.tasks.some((t) => t.kind === 'boss' && t.done); }
        if (!small && !b.air) { const lane = b.loops[0][4]; add('heavy', { x: lane.x, z: lane.z, yaw: 0 }, { type: 'post', x: lane.x, z: lane.z, yaw: rng() * 6 }); }
      }
    }
    // Who is posted in a bunker stays in it, whatever goes on over his head: each has a place there to make his stand (soldier.js holdDen)
    for (const b of this.bases) if (b.stands) { const free = [...b.stands]; let n = 0; for (const s of b.group.members) { const at = s.slot.at; if (at.y === undefined || at.role === 'perch' || !inDen(at.x, at.y, at.z)) continue; let q = at; if (s !== b.commander && at.role !== 'detail' && below(at.x, at.y, at.z) && free.length) { let bd = 1e9; for (const f of free) { const d = Math.hypot(f.x - at.x, f.z - at.z); if (d < bd) { bd = d; q = f; } } free.splice(free.indexOf(q), 1); } s.den = { hard: s === b.commander || at.role === 'detail' || n++ % 2 === 0, post: { type: 'post', x: q.x, y: q.y, z: q.z, yaw: q.yaw, sweep: 0.45 } }; } }
    // (and in the station under the sea every man keeps to his own floor)
    for (const b of this.bases) if (b.poi.lab) { let n = 0; for (const s of b.group.members) { const q = s.slot.at; if (q.y !== undefined && NR.below(q.x, q.y, q.z)) s.den = { lab: true, hard: n++ % 2 === 0, post: { type: 'post', x: q.x, y: q.y, z: q.z, yaw: q.yaw || 0, sweep: 0.5 } }; } }
    // (as on the ship every man keeps to his own deck)
    for (const b of this.bases) if (b.poi.ship) { let n = 0; for (const s of b.group.members) { const q = s.slot.at; if (q.role !== 'perch') s.den = { ship: true, hard: n++ % 2 === 0, post: { type: 'post', x: q.x, y: q.y, z: q.z, yaw: q.yaw || 0, sweep: 0.5 } }; } }
    for (const b of this.bases) for (const s of b.group.members) if (b.cleared || this.secured(b, s)) s.gone = true;
    // patrols along the roads between bases
    const roads = g.world.roads.filter((r) => Math.hypot(r.pts[0][0] - r.pts[1][0], r.pts[0][1] - r.pts[1][1]) > 90);
    for (let i = 0; i < 13 && roads.length; i++) {
      const r = roads.splice((rng() * roads.length) | 0, 1)[0], group = new Group(this); this.groups.push(group); group.road = r;
      const n = Math.max(2, Math.round(Math.hypot(r.pts[0][0] - r.pts[1][0], r.pts[0][1] - r.pts[1][1]) / 30)), pts = [];
      const A = r.pts[0], B = r.pts[1], at = (k) => ({ x: A[0] + (B[0] - A[0]) * k, z: A[1] + (B[1] - A[1]) * k });
      for (let k = 1; k < n; k++) pts.push(at(k / n)); for (let k = n - 2; k > 1; k--) pts.push(at(k / n));
      if (pts.length < 2) pts.push(at(0.1));
      let lead = null;
      for (let k = 0; k < 3; k++) {
        const s = this.recruit(['rifle', 'scout', 'rifle'][k]);
        const p = pts[0]; s.slot = { at: { x: p.x + k * 1.4, z: p.z + k * 0.6, yaw: 0 }, orders: { type: 'patrol', points: pts, i: 1, lead, place: k } };
        if (!k) lead = s;
        s.group = group; group.members.push(s);
      }
    }
    // and patrols out in the wild: a loop through the woods and fields, away from roads and bases
    const W = g.world, firm = (x, z) => { const y = W.heightAt(x, z); return Math.abs(x) < HALF - 30 && Math.abs(z) < HALF - 30 && !W.inWater(x, z, y) && !W.inBase(x, z, 12) && !g.physics.blockedAt(x, z, y + 0.3, 1.2) && Math.abs(W.heightAt(x + 3, z) - y) < 1.6 && Math.abs(W.heightAt(x, z + 3) - y) < 1.6; };
    const wild = []; // (spread out: no two loops within 190 m of each other)
    for (let i = 0, tries = 0; i < 28 && tries < 1200; tries++) {
      const [cx, cz] = W.spot(rng, 120), R = 45 + rng() * 45;
      if (!firm(cx, cz) || W.friendly(cx, cz, 130) || Math.hypot(cx - BEGIN.x, cz - BEGIN.z) < R * 1.2 + 60 || W.pois.some((p) => Math.hypot(p.x - cx, p.z - cz) < (p.half || p.r || 20) + R) || wild.some((w) => Math.hypot(w.x - cx, w.z - cz) < 190)) continue;
      const pts = [];
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + rng() * 0.5, r = R * (0.7 + rng() * 0.5), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (firm(x, z)) pts.push({ x, z });
      }
      if (pts.length < 4) continue;
      i++; wild.push({ x: cx, z: cz });
      const group = new Group(this); this.groups.push(group); group.road = true;
      let lead = null; const n = 2 + (rng() < 0.5 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const s = this.recruit(['rifle', 'scout', 'rifle'][k]);
        const p = pts[0]; s.slot = { at: { x: p.x + k * 1.4, z: p.z + k * 0.6, yaw: 0 }, orders: { type: 'patrol', points: pts, i: 1, lead, place: k } };
        if (!k) lead = s;
        s.group = group; group.members.push(s);
      }
    }
    // response team, off the map until somebody sounds the alarm
    this.response = new Group(this); this.groups.push(this.response);
    for (let i = 0; i < REINFORCE; i++) { const s = this.recruit(i === 0 ? 'heavy' : i % 2 ? 'rifle' : 'scout'); s.group = this.response; s.reserve = true; this.response.members.push(s); }
    // those who go looking for the friendly posts now and then (bandit.js), off the map until then
    { const group = new Group(this), men = ['rifle', 'scout', 'rifle'].map((r) => { const s = this.recruit(r); s.group = group; s.reserve = true; group.members.push(s); return s; }); this.groups.push(group); this.probe = { group, men }; }
    for (const b of g.bots) if (b.gone) { b.alive = b.gone = false; b.mode = 'off'; b.model.root.visible = false; } else if (!b.reserve) this.muster(b);
  }
  // put a soldier (back) at the start of their duties
  // the same place, or if something stands there (a hut, a tree, a rock, water) the nearest open ground to it
  openGround(q) {
    const W = this.g.world, P = this.g.physics, low = q.y !== undefined && (W.below(q) || SK.near(q, 0) || (q.y < TOP - 2 && built(q.x, q.z)));
    const shut = (x, z) => { const y = P.groundAt(x, z, W.floorAt(x, z, q.y) + 0.5, 0.2); return P.blockedAt(x, z, y, 0.4) || (!low && W.inFootprint(x, z, 0.4)) || W.inWater(x, z, y); };
    if (shut(q.x, q.z)) for (let r = 0.5; r <= 6; r += 0.5) for (let a = 0; a < 16; a++) { const x = q.x + Math.cos(a * Math.PI / 8) * r, z = q.z + Math.sin(a * Math.PI / 8) * r; if (!shut(x, z)) return { ...q, x, z }; }
    return q;
  }
  muster(s) {
    const { at, orders } = s.slot, y = at.y !== undefined && orders.type !== 'patrol' ? at.y : this.g.world.floorAt(at.x, at.z, at.y);
    s.deploy(at.x, at.z, this.g.physics.groundAt(at.x, at.z, y + 0.5, 0.2), at.yaw || 0, s.group, { ...orders, i: 1, lead: orders.lead });
  }

  mayFire(s) {
    const t = this.g.time, n = (DIFFICULTY[this.g.settings.difficulty] || DIFFICULTY.normal).guns;
    for (const [k, until] of this.tokens) if (until < t || !k.alive || !k.visible) this.tokens.delete(k);
    if (!this.tokens.has(s) && this.tokens.size >= n) {
      // only a few shoot at once; whoever is clearly closer takes over from the furthest
      const p = this.g.player.pos, dist = (b) => Math.hypot(b.pos.x - p.x, b.pos.z - p.z);
      let far = null; for (const k of this.tokens.keys()) if (!far || dist(k) > dist(far)) far = k;
      if (!far || dist(s) + 6 > dist(far)) return false;
      this.tokens.delete(far);
    }
    this.tokens.set(s, t + 2.2);
    return true;
  }
  // (y: about how high, where there are two storeys)
  gridAt(x, z, y) { for (const gr of this.grids) if (gr.inside(x, z)) return gr.low && y !== undefined && below(x, y, z) ? gr.low : gr.ship ? (y !== undefined ? this.level(gr, SK.deckOf(y)) : gr) : gr.levels && y !== undefined && NR.below(x, y, z) ? this.level(gr, NR.floorOf(y)) : gr; return null; }
  // one floor of the station under the sea: laid out the first time it is wanted
  level(gr, i) { const W = this.g.world; if (gr.ship) return this.deck(gr, i); const y = NR.BED + NR.FLOORS[i]; return gr.levels[i] || (gr.levels[i] = new NavGrid(W, this.g.physics, { x: NR.AT.x, z: NR.AT.z, half: 8, y }, (x, z) => W.floorAt(x, z, y + 0.3))); }
  // and one deck of the ship, no wider than there is of it
  deck(gr, i) { const W = this.g.world, y = SK.DECKS[i], [mid, half] = [[19, 12], [17, 41], [-1, 66], [-7, 17], [-1, 27]][i]; return gr.levels[i] || (gr.levels[i] = new NavGrid(W, this.g.physics, { x: SK.AT.x, z: SK.AT.z + mid, half, y }, (x, z) => W.floorAt(x, z, y + 0.3))); }
  walkable(x, z, y) { const gr = this.gridAt(x, z, y); if (!gr) return { x: clamp(x, -HALF + 8, HALF - 8), z: clamp(z, -HALF + 8, HALF - 8), y }; const c = gr.cell(x, z); return c < 0 ? { x, z, y } : { ...gr.point(c), y }; }

  // The enemy's own guns are not suppressed. A firefight close by puts every guard who hears it straight into it, whatever
  // group he belongs to; further off they are on edge, and a patrol comes to look. They make for where the man firing
  // is shooting, more or less.
  gunfire(shooter) {
    const t = this.g.time; if (t < (shooter.dinAt || 0) || (shooter.state !== undefined && shooter.state !== 'combat')) return; shooter.dinAt = t + 0.4;
    const hear = this.g.wx ? this.g.wx.hear : 1, near = 60 * Math.max(0.75, hear), far = 110 * hear, p = shooter.point || this.g.player.pos, sure = shooter.visible || !shooter.point;
    for (const b of this.g.bots) {
      if (!b.alive || b.reserve || b === shooter || b.mode !== 'ground' || !b.group) continue;
      const d = this.g.world.earshot(b.pos, shooter.pos), G = b.group; if (d > far) continue;
      if (d > near) { G.waryUntil = Math.max(G.waryUntil, t + 120); if (b.state === 'calm' && b.orders && b.orders.type === 'patrol') b.investigate(shooter.pos, 10); continue; }
      if (b.state !== 'combat' && !b.grab) { b.duckT = Math.max(b.duckT, 0.2 + Math.random() * 0.4); b.engage(_v.set(p.x + (Math.random() - 0.5) * 10, p.y, p.z + (Math.random() - 0.5) * 10)); b.called = true; }
      // his group is in it for as long as the man firing has somebody to fire at
      if (G !== shooter.group && b.state === 'combat' && (sure || !G.hot)) { if (!G.hot) { G.hot = true; G.hotSince = t; } if (t - G.seenAt > 3) { G.seenAt = t - 3; G.at.copy(p); } }
    }
  }
  // The player's own guns, suppressed: quieter, not silent. Within `near` metres it is plainly a shot, and whoever hears it
  // comes hunting for where it came from; if it goes on he is in a fight. Out to `far` it is an odd noise worth a look, and a hunt
  // too if it goes on; a rifle further off than that makes him stop and stare that way. Those in a fight already place him by it.
  muffled(p, near, far) {
    const mine = this.g.world.mine; // (its crusher drowns a good deal: quarry.js)
    const t = this.g.time, k = (mine ? mine.hush(p) : 1) * (this.g.wx ? this.g.wx.hear : 1) * (0.6 + 0.4 * (DIFFICULTY[this.g.settings.difficulty] || DIFFICULTY.normal).keen);
    if (this.g.player.cloak) return;
    for (const b of this.g.bots) {
      if (!b.alive || b.reserve || b.mode !== 'ground' || b.grab || !b.group) continue;
      const d = this.g.world.earshot(b.pos, p), out = far * k * (far > 20 ? 1.6 : 1); if (d > out) continue;
      if (b.state === 'combat') { b.placeHim(p, 2 + d * 0.12); continue; }
      b.group.waryUntil = Math.max(b.group.waryUntil, t + 90);
      if (d > far * k) { if (b.state === 'calm') { b.investigate(p, 4 + d * 0.12); b.glance = b.state === 'suspect'; } continue; }
      b.shotsHeard = t - (b.shotHeardAt ?? -99) < 6 ? b.shotsHeard + 1 : 1; b.shotHeardAt = t;
      if (d > near * k && (b.shotsHeard < 3 || b.state === 'search')) { b.investigate(p, 4 + d * 0.12); continue; }
      const off = 2 + d * 0.12, at = _v.set(p.x + (Math.random() - 0.5) * 2 * off, p.y, p.z + (Math.random() - 0.5) * 2 * off);
      if (b.shotsHeard >= 3 && d <= near * k) b.engage(at, true);
      else if (b.state === 'search') b.point.copy(at);
      else { b.duckT = Math.max(b.duckT, 0.2 + Math.random() * 0.3); b.lured = false; b.searchAlone(at, 30 + Math.random() * 10, 9); b.shout(['Shots, {dir}!', 'That was a gunshot!', 'Suppressed fire, {dir}!', 'Gunfire, {dir}!'], true); }
    }
  }
  // Something made a noise. Everyone within earshot goes to look; loud noises put them on a hunt.
  noise(p, range, loud = false) {
    const mine = this.g.world.mine; if (mine && !loud) range *= mine.hush(p);
    range *= this.g.wx ? this.g.wx.hear : 1; // rain drowns out a good deal
    if (!loud) range *= (DIFFICULTY[this.g.settings.difficulty] || DIFFICULTY.normal).keen; // footsteps, a suppressed gun
    for (const b of this.g.bots) {
      if (!b.alive || b.state === 'combat') continue;
      const d = this.g.world.earshot(b.pos, p);
      if (d < range) b.hear(p, loud);
    }
  }

  // dev, invisible: whoever is after the player gives it up, there and then, and nobody else takes it up (soldier.js)
  standDown() {
    const g = this.g; if (this.response) this.response.due = null;
    for (const gr of this.groups) { gr.hot = gr.flanking = gr.shaken = false; gr.searchUntil = gr.waryUntil = -1; gr.check = null; if (gr.base) g.audio.stopSiren(gr.base.poi, 2); }
    for (const b of g.bots) if (b.alive && !b.grab && !b.foe && b.state !== 'calm') b.stand();
    for (const h of this.helis) if (h.ai && h.ai.phase !== 'crew') h.ai.sees = false;
  }
  siren(group) {
    if (this.g.player.cloak) return;
    const g = this.g, b = group.base, R = this.response;
    if (!this.alarms.canSound(b)) return; // the post is wrecked, or has no power: nobody can raise the alarm
    g.audio.siren(b.alarm ? { x: b.alarm.c.x, y: b.alarm.c.y, z: b.alarm.c.z, key: b.poi } : b.poi);
    const slow = this.done('Ridgeway Relay', 'relay'), dry = this.done('Murkwater Fuel Depot', 'fuel');
    // those standing by to answer an alarm (the air base) go straight for where the trouble is
    for (const s of b.qrf || []) if (s.alive && s.state !== 'combat' && s.mode === 'ground') { s.called = true; s.engage(group.at); } if (b.qrf && b.qrf.length) { group.hot = true; group.hotSince = g.time; group.seenAt = Math.max(group.seenAt, g.time); }
    // (nothing on the screen says so: the siren is heard, and who comes is seen when he comes)
    // and the helicopter on the pad is crewed and sent up to hunt, if there is fuel to fly it
    for (const h of this.helis) if (b.tasks.includes(h.task) && h.landed && !h.rider && !dry) h.scramble(group.at);
    // (one team for the whole island: those he has got away from, far behind him and no longer after him, are free to be sent again)
    if (R.members.some((s) => s.alive && (R.hot || s.grab || s.pos.distanceTo(g.player.pos) < SLEEP)) || this.response.due) return;
    // with the relay down, the call goes out by whatever radio is left and the team is a minute coming
    if (slow) { this.response.due = { t: g.time + 55, group }; return; }
    this.sendResponse(group);
  }
  sendResponse(group) {
    const g = this.g, b = group.base, R = this.response;
    R.due = null; if (!b.gates.length || b.cleared) return; // (nobody comes up a road to a rig at sea)
    // they come up the road, from well away from the player
    let best = null, bd = -1;
    for (const gate of b.gates) {
      const dx = Math.sign(Math.round((gate.x - b.poi.x) / 10)), dz = Math.sign(Math.round((gate.z - b.poi.z) / 10));
      const x = clamp(gate.x + dx * 45, -HALF + 20, HALF - 20), z = clamp(gate.z + dz * 45, -HALF + 20, HALF - 20), d = Math.hypot(x - g.player.pos.x, z - g.player.pos.z);
      if (d > bd) { bd = d; best = { x, z }; }
    }
    R.members.forEach((s, i) => {
      if (g.player.drag && g.player.drag.b === s) return; // (the body he has by the collar stays one)
      const { x, z } = this.openGround({ x: best.x + (i % 3) * 2 - 2, z: best.z + (i / 3 | 0) * 2 }); // (not in a tree)
      s.deploy(x, z, g.physics.groundAt(x, z, g.world.heightAt(x, z) + 1, 0.3), 0, R, { type: 'patrol', points: b.loops[1], i: i, lead: null });
      s.reserve = false; s.called = true; s.engage(group.at); // (here now, for the sights, the dog and everybody else)
    });
    R.hot = true; R.seenAt = g.time + Math.max(20, (bd - 60) / 2.6); /* (the way there is long at the pit and the air base) */ R.hotSince = g.time; R.at.copy(group.at);
  }

  // has that objective been done (whether or not its site is cleared yet)
  done(name, kind) { const b = this.bases.find((x) => x.name === name), t = b && b.tasks.find((x) => x.kind === kind); return !!(b && b.won) || !!(t && t.done); }

  onKill(killer, victim) {
    if (victim.isPlayer) return;
    const g = this.g;
    this.bodies.push(victim); if (this.bodies.length > 24) this.bodies.shift();
    victim.diedAt = g.time; victim.deathPos = victim.pos.clone(); victim.missed = false;
    if (victim.pos.distanceToSquared(g.camera.position) < 150 * 150 && !victim.deck && !(victim.lastHit && (victim.lastHit.cause === 'ko' || victim.lastHit.cause === 'bite'))) { // (knocked out: no blood)
      const { x, z } = victim.pos, top = victim.pos.y + 0.5, G = (a, b) => g.physics.groundAt(x + a, z + b, top, 0.1), e = 0.45;
      const y = G(0, 0), dx = G(e, 0) - G(-e, 0), dz = G(0, e) - G(0, -e);
      // the slope under him, unless a step or a kerb is in it (then the pool lies flat)
      const n = Math.abs(dx) < 0.5 && Math.abs(dz) < 0.5 ? new THREE.Vector3(-dx, 2 * e, -dz).normalize() : null;
      g.effects.bloodPool(victim.pos, y, n); if (killer && killer.mate) g.effects.poolList[g.effects.poolList.length - 1].seen = true;
    }
    if (killer && (killer.isPlayer || killer.dog)) { if (victim.prisoner) this.save.prisoners = (this.save.prisoners || 0) + 1; else this.save.kills++; }
    victim.group.wipedAt = g.time; if (g.bandit) { g.bandit.killed(victim, killer); g.raid.killed(victim, killer); }
    for (const b of this.bases) if (b.commander === victim) { const t = b.tasks.find((x) => x.kind === 'boss'); if (t) this.finish(t); }
    // in a fight, the men nearby shout it out
    if (victim.group.hot) { let near = null, nd = 30; for (const b of g.bots) { if (!b.alive || b.group !== victim.group) continue; const d = b.pos.distanceTo(victim.pos); if (d < nd) { nd = d; near = b; } } if (near) near.shout(['Man down!', `${victim.callsign} is down!`, "He's down! Man down!"], true); }
    // whoever saw him drop knows what it means; in a fight it shakes the ones beside him
    for (const b of g.bots) if (b.alive && b !== victim && b.mode === 'ground' && (!(killer && killer.mate) || b.state === 'combat')) b.witness(victim, killer);
    if (killer && killer.mate) { victim.found = victim.missed = true; return; } // his kills give nothing away: no body found, no man missed on the radio
    if (victim.group.hot || !killer) return;
    // the thump of someone going down
    const quiet = g.player.knifeT > 0 || !!killer.dog;
    for (const b of g.bots) if (b.alive && b !== victim && !b.shock && g.world.earshot(b.pos, victim.pos) < (quiet ? 3.5 : 8)) b.investigate(victim.pos, 1);
  }

  // ---------------- deployment ----------------
  // A safe spot as near the ring (rMin..rMax round cx, cz) as can be found, trying the side `a0` first:
  // dry, level and clear, off the roads, well outside every site still held, and far from every
  // soldier on his feet and from the routes the patrols walk.
  safeSpot(cx, cz, rMin, rMax, a0) {
    const g = this.g, W = g.world, P = g.physics;
    const men = g.bots.filter((b) => b.alive && !b.reserve && b.mode !== 'off');
    const routes = this.routes || (this.routes = g.bots.flatMap((b) => (b.slot && b.slot.orders.points) || []));
    const held = this.bases.filter((b) => !b.cleared);
    for (let r = rMin; r <= rMax; r += 15) for (let i = 0; i < 24; i++) {
      const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (Math.abs(x) > HALF - 25 || Math.abs(z) > HALF - 25) continue;
      const y = W.heightAt(x, z);
      if (!W.isClear(x, z, 2) || W.lakeAt(x, z, 1.4) || W.waterLevel(x, z) > y - 0.1 || P.blockedAt(x, z, y, 1.5) || W.pathDist(x, z) < 8) continue;
      if (Math.abs(W.heightAt(x + 3, z) - y) + Math.abs(W.heightAt(x, z + 3) - y) > 1.4) continue;
      if (held.some((b) => Math.max(Math.abs(x - b.poi.x), Math.abs(z - b.poi.z)) < b.poi.half + 75)) continue;
      if (men.some((b) => Math.hypot(b.pos.x - x, b.pos.z - z) < 90)) continue;
      if (routes.some((q) => Math.hypot(q.x - x, q.z - z) < 40)) continue;
      return { x, z, y: P.groundAt(x, z, y + 2, 0.3) };
    }
    return null;
  }
  // The active mission: whichever site the player has picked on the map (missions.js), or none.
  current() { return this.bases.find((b) => b.name === this.save.active && !b.cleared) || null; }
  activate(b) {
    // (the oil rigs asked for with part of the work done or men down from another time: all of it starts over, unless he is still there)
    if (b && this.begun(b)) this.startOver(b);
    this.save.active = b ? b.name : ''; if (b && kept(b) && b.cleared && !b.again) { b.again = true; this.save.again.push(b.name); if (!this.retake(b)) this.g.hud.toast(`${b.name}: starts over once you are well away from it`, 4); }
    this.store();
  }
  // An oil rig partly taken: work done there, or men down.
  begun(b) { return b.poi.kind === 'rig' && !b.cleared && (b.tasks.some((t) => t.done) || b.group.members.some((s) => !s.alive)); }
  forget(b) { this.save.done = this.save.done.filter((n) => !n.startsWith(`${b.name}:`)); this.save.redo = this.save.redo.filter((n) => n !== b.name); }
  // All of it from the beginning, every man back. Asked for on the map, which covers the view, so he only has to be off the platforms; on them it is kept in mind until he has left (refill).
  startOver(b) {
    if (this.retake(b, b.poi.half + 40)) { this.forget(b); this.g.hud.toast(`${b.name} starts over: all ${b.group.members.length} guards are back`, 4); }
    else { if (!this.save.redo.includes(b.name)) this.save.redo.push(b.name); this.g.hud.toast(`${b.name}: starts over once you have left it`, 4); }
    this.store();
  }
  // An oil rig to be played again: the friendly forces go, and it is manned, mended and stocked as at first. Never with the player there to see it.
  retake(b, R = SLEEP + b.poi.half) { const g = this.g, p = b.poi, c = g.camera.position; if (Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z) < R || Math.hypot(p.x - c.x, p.z - c.z) < R) return false; if (g.bandit && g.bandit.here === p) g.bandit.reset(); this.reset(b); return true; }
  fromSave(b) { const D = this.save.done || []; if (!b.won) for (const t of b.tasks) if (D.includes(`${b.name}:${t.kind}`)) { t.burnt = D.includes(`${b.name}:${t.kind}:burnt`); this.finish(t, true); } }
  // The men of a rig that has been taken (t.secure: the decks that go with it): whose post is there.
  secured(b, s) { return !!s.slot && b.tasks.some((t) => t.secure && t.done && this.belongs(t, s)); }
  belongs(t, s) { const { x, z } = s.slot.at; return t.secure.some(([x0, x1, z0, z1]) => x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1); }
  dismiss(b) { for (const s of b.group.members) if (this.secured(b, s)) { s.alive = false; s.mode = 'off'; s.model.root.visible = false; } }
  // Taking the oil rigs: a platform is secure once nobody of its garrison is on his feet. The last two or three do not have to
  // be searched for: they are given away by their own radio. (Nothing is said about it: they are on the minimap.)
  updateSecure() {
    const g = this.g; for (const b of this.bases) {
      if (!kept(b) || b.cleared || Math.hypot(b.poi.x - g.player.pos.x, b.poi.z - g.player.pos.z) > 400) continue;
      for (const t of b.tasks) {
        if (!t.secure || t.done) continue; const left = b.group.members.filter((s) => s.alive && this.belongs(t, s)); for (const s of this.response.members) if (s.alive && !s.reserve && Math.max(Math.abs(s.pos.x - b.poi.x), Math.abs(s.pos.z - b.poi.z)) < b.poi.half + 25) left.push(s); /* (those who came to help are not "quiet" either) */ if (!left.length) { this.finish(t); continue; }
        if (left.length < 4 && t.left !== left.length && b.group.members.some((s) => !s.alive && this.belongs(t, s))) { t.left = left.length; for (const s of left) g.recon.mark(s); }
      }
    }
  }
  // The one the player is busy with: a site he is at and that is still held, active or not, or else the active one.
  focus() { const p = this.g.player.pos; return this.bases.find((b) => !b.cleared && Math.hypot(b.poi.x - p.x, b.poi.z - p.z) < b.poi.half + (b.won ? 60 : 12)) || this.current(); }
  // A site that has been taken does not stay empty: once the player is so far off that its guards would be asleep, and is
  // not looking, it is manned and stocked as it was at first, to be taken again if he likes. The operation keeps its progress.
  // (Not the oil rigs: the friendly forces hold those from then on, bandit.js, until he asks for the mission again.)
  refill() {
    const g = this.g, pl = g.player.pos, cam = g.camera;
    for (const b of this.bases) {
      // the helicopter on the rigs' helideck: flown off or wrecked, there is another by the time he comes back
      if (b.ride) { const h = this.helis.find((q) => q.task === b.ride), at = b.ride.home; if ((!h || h.dead || h.pos.distanceTo(at) > 15) && at.distanceTo(pl) > SLEEP && at.distanceTo(cam.position) > SLEEP) this.newHeli(b.ride); }
      if (this.save.redo.includes(b.name)) { if (!b.cleared && this.retake(b)) { this.forget(b); this.store(); return; } continue; }
      if (b.again && b.cleared) { if (this.retake(b)) return; continue; }
      if (!b.won || kept(b) || !(b.cleared || b.tasks.some((t) => t.done) || b.group.members.some((s) => !s.alive))) continue;
      const p = b.poi, R = SLEEP + p.half; if (Math.hypot(p.x - pl.x, p.z - pl.z) < R || Math.hypot(p.x - cam.position.x, p.z - cam.position.z) < R) continue;
      if (b.group.members.some((s) => s.alive && s.group.hot && s.pos.distanceTo(pl) < 150) || this.charges.some((c) => b.tasks.includes(c.t)) || this.chain.some((c) => b.tasks.includes(c.t))) continue;
      cam.getWorldDirection(_d); _v.set(p.x - cam.position.x, 0, p.z - cam.position.z).normalize(); if (_v.dot(_d) > 0.2) continue;
      this.reset(b); return; // (one at a time)
    }
  }
  reset(b) {
    const g = this.g, p = b.poi, G = b.group; g.wreckage.reset(p);
    for (const t of b.tasks) {
      t.done = t.armed = t.stolen = false; if (t.secure) t.left = undefined; // (an aircraft's is its burnt-out hull, which restore takes away)
      if (t.kind === 'heli') this.newHeli(t); else if (t.restore) t.restore(); // (half done as well: two beacons of three, a valve)
    }
    b.cleared = false; if (b.ride) this.newHeli(b.ride);
    for (const q of this.c4.list) if (!q.v && (q.host ? q.host.what === 'man' && G.members.includes(q.host.v) : Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < p.half + 30 && !this.c4.held(q))) this.c4.drop(q); // (it was on a wreck that is gone, or on a dead man who is about to be a live one)
    for (const s of G.members) this.muster(s);
    G.hot = G.flanking = G.shaken = false; G.searchUntil = G.waryUntil = -1; G.seenAt = -99; G.sirenAt = -999; G.check = null; G.radioAt = undefined;
    this.bodies = this.bodies.filter((s) => !G.members.includes(s));
    this.prisoners.lockUp(b); this.alarms.mend(b); g.loot.restock(p.x, p.z, p.half + 4);
    for (const gn of g.world.gens || []) if (gn.poi === p && gn.dead) { gn.dead = false; gn.hp = 1; g.scene.add(gn.mesh); for (const c of gn.lost || []) if (c.obj) g.world.culled.push(c); else g.physics.add(c); gn.lost = null; g.world.stirred++; }
    p.powerDead = false; p.fixer = null; if (p.power === false) this.setPower(p, true); this.lights.mend(p);
    // its 4x4s back where they stood, unless the player has one or left it close by
    for (const c of b.cars || []) { const v = c.v; if (v === g.player.ride || v.pos.distanceTo(g.player.pos) < SLEEP || !v.dead && Math.hypot(v.pos.x - c.x, v.pos.z - c.z) < 6) continue; v.dead = false; v.unpark(); v.vel.set(0, 0, 0); v.speed = 0; v.yaw = c.yaw; v.pos.set(c.x, g.physics.groundAt(c.x, c.z, g.world.heightAt(c.x, c.z) + 1, 1), c.z); v.park(); }
  }
  // A fresh machine on the pad. One the player flies, or has left near him, stays his.
  newHeli(t) {
    t.pos.copy(t.home || t.pos); const g = this.g, old = this.helis.find((h) => h.task === t); if (old && !old.dead && !old.ai && !old.rider && old.landed && old.pos.distanceTo(t.pos) < 4) return;
    if (old && old !== g.player.ride && (old.pos.distanceTo(g.player.pos) > SLEEP || old.dead && old.pos.distanceTo(t.pos) < 15)) { old.dispose(); if (old.search) old.search.removeFromParent(); g.audio.setMinigunAt(old, null); this.vehicles.splice(this.vehicles.indexOf(old), 1); }
    if (old) { this.helis.splice(this.helis.indexOf(old), 1); if (this.vehicles.includes(old)) { old.task = { done: true }; this.helis.push(old); } }
    if (old && old.left && old.pos.distanceTo(t.pos) < 15) { old.left.remove(); old.left = null; } // (the wreck of the last one is cleared away)
    const h = new Helicopter(g, t); this.helis.push(h); this.vehicles.push(h); if (t.ride) h.park();
  }
  // Where the player starts out for a site: outside it, on the side they come from (the last site cleared, or
  // the coast if there is none), out of sight of its guards.
  staging(b) {
    const last = this.lastDone(), prev = last === b ? null : last, p = b.poi;
    if (!last && b.name === CHAIN[0]) { const s = this.safeSpot(BEGIN.x, BEGIN.z, 0, 120, Math.PI); if (s) return s; }
    const a0 = prev ? Math.atan2(prev.poi.z - p.z, prev.poi.x - p.x) : p.sea ? Math.atan2(-p.z, -p.x) : p.deep ? Math.PI : Math.atan2(p.z, p.x); // (from the middle of the island outwards: the shore)
    return this.safeSpot(p.x, p.z, p.half + 85, p.half + 330, a0);
  }
  lastDone() { const n = this.save.cleared[this.save.cleared.length - 1]; return this.bases.find((b) => b.name === n) || null; }
  put(p, face, banner = '') {
    const g = this.g;
    if (g.player.riding) g.player.dismount();
    g.player.deploy(p.x, p.z, p.y, Math.atan2(-(face.x - p.x), -(face.z - p.z)));
    if (banner) g.hud.banner(banner, '#e6e8e1');
  }
  // Starting (or continuing) the operation: outside the site of the active mission, or the last one cleared if none is active.
  insert() {
    this.advance(); const g = this.g, b = this.current() || this.lastDone() || this.bases[0], p = this.staging(b) || this.fallback(b);
    this.put(p, b.poi); // (where he is and where to go are on the map; only the briefing is announced)
    if (this.save.intro !== OP) { this.save.intro = OP; this.store(); if (!this.teaches()) this.brief(); } // (the opening has told the rest; the tutorial calls the briefing when it is over)
  }
  fallback(b) { if (b.poi.sea) for (let r = b.poi.half; r < 600; r += 4) { const x = b.poi.x - r * Math.SQRT1_2 * Math.sign(b.poi.x), z = b.poi.z - r * Math.SQRT1_2 * Math.sign(b.poi.z), y = this.g.world.heightAt(x, z); if (y > 2.5) return { x, z, y }; } const x = b.poi.x + b.poi.half + 120, z = b.poi.z; return { x, z, y: this.g.world.heightAt(x, z) }; }
  // After the player is killed. The men who are down stay down, so the progress made holds; the rest
  // stand down and go back to their posts, on edge. REAPER comes to again a little way off, out of
  // their reach, as near as is safe to where it happened.
  redeploy() {
    const g = this.g, at = g.player.pos.clone(), b = this.current() || this.nearestBase(at);
    this.save.deaths++;
    for (const gr of this.groups) {
      gr.hot = false; gr.searchUntil = -1; gr.sirenAt = -999; gr.check = null;
      gr.waryUntil = gr.base ? g.time + 150 : -1;
      for (const s of gr.members) {
        if (gr.crew) continue;
        if (s.reserve || !s.slot) { s.reserve = true; s.alive = false; s.mode = 'off'; s.model.root.visible = false; continue; }
        if (!s.alive) continue;
        if (!gr.base || !gr.base.cleared) this.muster(s);
      }
    }
    this.response.due = null; if (g.bandit) { g.bandit.reset(); g.raid.reset(); if (g.extract) g.extract.reset(); }
    if (this.traffic) for (const v of this.traffic.list) this.traffic.reset(v);
    if (this.seas) this.seas.reset();
    this.tokens.clear();
    const away = b ? Math.atan2(at.z - b.poi.z, at.x - b.poi.x) : 0;
    const p = this.safeSpot(at.x, at.z, 30, 420, away) || (b && this.staging(b)) || this.fallback(b || this.bases[0]);
    this.put(p, b ? b.poi : at, 'BACK IN THE FIGHT');
    this.store();
  }
  // Is he in a fight: someone near enough is at him now, or was a few seconds ago. (Being looked for is not one.)
  get fighting() {
    const g = this.g, pl = g.player, t = g.time; if (g.bots.some((b) => b.alive && b.mode === 'ground' && b.state === 'combat' && b.pos.distanceToSquared(pl.pos) < 300 * 300) || (this.helis || []).some((h) => h.ai && !h.dead && h.ai.sees)) this.foughtAt = t;
    return t - Math.max(this.foughtAt ?? -99, pl.attackedAt ?? -99) < 4;
  }
  open() { return this.bases.some((b) => !b.won); } // is there anything left to do
  store() { try { if (this.g.player) this.save.kit = this.g.player.kitSave(); localStorage.setItem(KEY, JSON.stringify(this.save)); } catch (e) { /* storage full or blocked */ } }

  // ---------------- objectives ----------------
  nearestBase(p, any = true) {
    let best = null, bd = 1e9;
    for (const b of this.bases) { if (b.cleared && !any) continue; const d = Math.hypot(b.poi.x - p.x, b.poi.z - p.z) - (b.cleared ? -200 : 0); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  finish(t, silent = false) {
    if (t.done) return;
    t.done = true;
    if (t.wreck && !t.stolen) t.wreck(silent); // silent: restored from the save, no blast
    if (silent) return;
    if (t.parts && t.parts.some((q) => q.blow && !q.gone)) this.chain.push({ t, at: this.g.time + 0.55 });
    const g = this.g, b = this.bases.find((x) => x.tasks.includes(t));
    if (!b.won) { (this.save.done || (this.save.done = [])).push(`${b.name}:${t.kind}`); const h = t.home && !t.stolen && this.helis.find((q) => q.task === t); if (h && h.dead && h.pos.distanceTo(t.home) < 15) this.save.done.push(`${b.name}:${t.kind}:burnt`); this.store(); }
    const l = t.set && lines(b.name, b.tasks).find((q) => q.set === t.set); // (one of several: how many so far)
    g.hud.toast(l && !l.done ? t.secure ? `${t.short} secured: ${l.n} of ${l.of}` : `Aircraft destroyed: ${l.n} of ${l.of}` : `Objective complete: ${l ? l.label : t.label}`); if (!b.won && (!l || l.done)) this.radio.play(b, t.set || t.kind, 4.4);
    this.advance();
  }
  // A site is cleared once everything there is done, whichever it is. Nothing takes its place: the next one is the player's to pick.
  advance() {
    const g = this.g;
    for (const b of this.bases) {
      if (b.cleared || !b.tasks.every((x) => x.done)) continue;
      const again = b.won; b.cleared = b.won = true; this.save.redo = this.save.redo.filter((n) => n !== b.name); if (this.save.active === b.name) this.save.active = ''; if (b.again) { b.again = false; this.save.again = this.save.again.filter((n) => n !== b.name); }
      g.player.resupply();
      if (again) g.hud.banner(`${b.name.toUpperCase()} CLEARED AGAIN`, '#e6e8e1');
      else { this.save.cleared.push(b.name); if (this.open()) { this.radio.play(b, 'done', 4.4); this.notify('debrief:' + b.name); } else g.finishCampaign(); }
      this.store();
    }
  }
  // What can the player do with E here? Returns true when it has taken over the prompt.
  // Power. Each base's generators feed its floodlights and the lights in its buildings. Cut it and the whole
  // place goes dark (at night that is cover; by day it changes little). The guards notice: someone calls it
  // out, the base turns wary, and the nearest man on his feet is sent to the generator. If he gets there and
  // works on it for a while, the power comes back; drop him first and it stays off until someone else goes.
  cutPower(gn) {
    const g = this.g, p = gn.poi; if (p.power === false) return;
    p.power = false; p.powerGen = gn; p.fixer = null; p.fixAt = g.time + 4 + Math.random() * 3; p.fixT = 0; p.called = false;
    this.setPower(p, false);
    g.audio.charge('switch', new THREE.Vector3(gn.x, gn.y + 1, gn.z), 1); // the breaker thrown
    this.noise(new THREE.Vector3(gn.x, gn.y, gn.z), 6);
    const b = this.bases.find((q) => q.poi === p), mute = b && b.alarm && !b.alarm.dead && !b.cleared, dark = p.lab || (g.tod && g.tod.night);
    g.hud.toast(p.lab && mute ? 'Power cut: the station is dark, the alarm is out' : p.lab ? 'Power cut: the station is dark' : dark ? (mute ? 'Power cut: lights and alarm are out' : 'Power cut: the base is dark') : mute ? 'Power cut: the alarm is out' : 'Power cut', 2.5);
  }
  // shot to pieces: a fuel fire and a bang the whole base hears, and the power is gone for good
  blowGen(gn) {
    const g = this.g, p = gn.poi, at = new THREE.Vector3(gn.x, gn.y + 0.8, gn.z);
    gn.dead = true; gn.lost = [];
    g.effects.explosion(at, 0.55); g.audio.explosion(at);
    shatter(gn.mesh, at, { keep: 0.35, pieces: 26, force: 1 });
    for (const c of [...g.physics.query(gn.x - 0.2, gn.z - 0.2, gn.x + 0.2, gn.z + 0.2)]) if (c.type === 'box' && c.kind === 'static' && c.maxY > gn.y + 0.8 && c.maxY < gn.y + 3 && c.maxX - c.minX < 5 && c.maxZ - c.minZ < 5) { g.physics.remove(c); gn.lost.push(c); } // (gone, and nothing to walk into where it stood)
    const ci = g.world.culled.findIndex((c) => c.obj === gn.mesh); if (ci >= 0) { gn.lost.push(...g.world.culled.splice(ci, 1)); g.world.stirred++; }
    gn.mesh.removeFromParent();
    if (g.campaign.lights) g.campaign.lights.blast(at, 1);
    this.noise(at, 60);
    p.powerDead = true;
    if (p.power !== false) { this.cutPower(gn); } else g.hud.toast('Generator destroyed', 2);
  }
  setPower(p, on) {
    const g = this.g, W = g.world;
    p.power = on;
    for (const l of W.lamps || []) if (l.poi === p) this.lamps.refresh(l);
    this.lights.power(p, on); if (!on) g.audio.stopSiren(p, 2); // (the siren runs down with it)
  }
  updatePower(dt) {
    const g = this.g, t = g.time;
    for (const p of g.world.powerPois || []) {
      if (p.power !== false || p.powerDead || t < p.fixAt) continue;
      const gr = this.groups.find((x) => x.base && x.base.poi === p);
      const live = gr ? gr.members.filter((m) => m.alive && !m.reserve) : [];
      if (!live.length) continue; // nobody left to fix it: dark for good
      const gn = p.powerGen, at = new THREE.Vector3(gn.x, gn.y, gn.z);
      let s = p.fixer;
      if (!s || !s.alive) {
        // the first time, someone calls it out and they all get jumpy
        if (!p.called) { p.called = true; const c = live[0]; if (c.shout) c.shout(["Power's out!", 'Who killed the lights?', 'Generator just died!'], true); }
        gr.waryUntil = Math.max(gr.waryUntil || 0, t + 120);
        let best = null, bd = 1e9;
        for (const m of live) { if (m.state === 'combat' || m.orders.type === 'tower' || (p.lab ? !m.den || !NR.sameFloor(gn, m.den.post) : m.den && !inDen(gn.x, gn.y, gn.z))) continue; const d = m.pos.distanceTo(at); if (d < bd) { bd = d; best = m; } }
        if (!best) { p.fixAt = t + 20; continue; }
        p.fixer = s = best; p.fixT = 0; if (s.fixing === undefined) s.fixing = false;
      }
      if (s.state === 'combat') { p.fixAt = t + 30; p.fixer = null; continue; }
      const d = Math.hypot(s.pos.x - gn.x, s.pos.z - gn.z); s.mending = t + 1; // (soldier.js holdDen: his post can wait)
      if (d > 6) { if (s.state !== 'suspect' || s.point.distanceTo(at) > 2) s.investigate(at, 0.4); else if (s.stateT > 15) s.stateT = 15; continue; } // on his way (kept from giving up and going back to his post)
      // at it: a while of work, a cough of the engine, and the lights come back
      s.face = Math.atan2(-(gn.x - s.pos.x), -(gn.z - s.pos.z)); if (s.stateT > 15) s.stateT = 15;
      if ((p.fixT += dt) > 9) {
        p.fixer = null; p.called = false; this.setPower(p, true);
        g.audio.charge('switch', at, 1); if (s.shout) s.shout(['Got it. Power is back.', "That's got it.", 'Power restored.'], true);
      }
    }
  }
  // Is he really at it? Not through a wall: nothing solid between him and the thing (but the thing itself), and a computer
  // is worked from in front of its screen.
  atHand(pl, at, screen = null) {
    if (screen && (pl.pos.x - screen.x) * (at.x - screen.x) + (pl.pos.z - screen.z) * (at.z - screen.z) < 0.1) return false;
    const y = screen ? 1.4 : 1.0; _o.set(pl.pos.x, pl.pos.y + y, pl.pos.z); _d.set(at.x, at.y + (screen ? 1.6 : 1.0), at.z).sub(_o); const d = _d.length(); if (d < 0.05) return true;
    const h = this.g.physics.raycast(_o, _d.divideScalar(d), d, null, false); if (!h) return true;
    const c = h.c; if (screen || !c) return false;
    return c.type === 'box' ? at.x > c.minX - 0.6 && at.x < c.maxX + 0.6 && at.z > c.minZ - 0.6 && at.z < c.maxZ + 0.6 && Math.max(c.maxX - c.minX, c.maxZ - c.minZ) < 9 && Math.min(c.maxX - c.minX, c.maxZ - c.minZ) > 0.5 : Math.hypot(at.x - c.x, at.z - c.z) < (c.r || 0) + 0.6;
  }
  canCharge(pl, t) { return !!t.plant && !t.done && !t.armed && !(t.after && !t.after.done) && Math.hypot(t.pos.x - pl.pos.x, t.pos.z - pl.pos.z) < t.reach && Math.abs(t.pos.y - pl.pos.y) < 2.5 && this.atHand(pl, t.pos, t.screen); }
  interact(pl, dt, input) {
    const g = this.g; if (g.world.lab && g.world.lab.use(pl, dt, input)) return true;
    let job = null;
    let wait = null;
    for (const b of this.bases) {
      if (Math.hypot(b.poi.x - pl.pos.x, b.poi.z - pl.pos.z) > b.poi.half + 8) continue;
      for (const t of b.tasks) if (t.todo && !t.done) { for (const q of t.todo()) if (t.parts.some((o) => o.gone && o.pos === t.pos) || q.pos.distanceToSquared(pl.pos) < t.pos.distanceToSquared(pl.pos)) t.pos = q.pos; } else if (t.parts && !t.done && !t.armed) for (const q of t.parts) if (q.pos.distanceToSquared(pl.pos) < t.pos.distanceToSquared(pl.pos)) t.pos = q.pos; // (whichever of them he is at)
      for (const t of b.tasks) if (!t.done && !t.armed && t.kind !== 'boss' && !(t.todo && !t.todo().length) && Math.hypot(t.pos.x - pl.pos.x, t.pos.z - pl.pos.z) < t.reach && Math.abs(t.pos.y - pl.pos.y) < 2.5 && !(t.kind === 'sample' && pl.pos.z < t.pos.z - 0.7) && (t.kind === 'rescue' || this.atHand(pl, t.pos, t.screen))) {
        // (at each site its objectives in the order that makes sense)
        if (t.after && !t.after.done) wait = `${t.after.label} first`;
        else job = { t, b, label: t.plant ? 'Set the charge' : t.kind === 'rescue' ? 'Cut the padlock' : t.kind === 'track' ? 'Plant the tracker beacon' : t.kind === 'flood' ? 'Open the sea valve' : t.kind === 'photo' ? 'Take pictures' : t.label, time: t.plant ? SET.time : t.kind === 'rescue' ? 2.6 : t.kind === 'track' ? 2.4 : t.kind === 'flood' ? 3 : t.kind === 'sample' ? KIT.time : t.kind === 'photo' ? 2.6 : 4 };
      }
    }
    // a base's generator: cut its power (only while it is on)
    if (!job && !wait) for (const gn of g.world.gens || []) {
      if (gn.dead || gn.poi.power === false || Math.hypot(gn.x - pl.pos.x, gn.z - pl.pos.z) > 3 || Math.abs(gn.y - pl.pos.y) > 2 || !this.atHand(pl, gn)) continue;
      job = { gen: gn, label: 'Cut the power', time: 2.2 }; break;
    }
    if (!job || job.gen) { const a = this.alarms.near(pl), q = job && job.gen; if (a && !(q && Math.hypot(q.x - pl.pos.x, q.z - pl.pos.z) < a.pos.distanceTo(pl.pos))) job = { post: a, label: 'Disable the alarm', time: CUT_TIME }; } // (its mast, if that is the nearer: alarms.js)
    if (!job && wait) { if (this.hold) g.hud.progress(null); this.hold = 0; this.holdTask = null; g.hud.prompt(wait); return true; }
    if (!job) for (const c of this.fires) {
      if (Math.hypot(c.x - pl.pos.x, c.z - pl.pos.z) >= 3.6) continue;
      // no rest with a fight on here: shot at lately, or a hunting party out within reach of the camp
      // (a fight across the island does not count)
      const hunted = g.time - pl.attackedAt < 20 || this.groups.some((gr) => gr.hot && gr.members.some((m) => m.alive && !m.reserve && m.mode === 'ground' && Math.hypot(m.pos.x - c.x, m.pos.z - c.z) < 150));
      if (hunted) { this.hold = 0; this.holdTask = null; g.hud.prompt('Cannot rest: enemies are hunting you nearby'); return true; }
      job = { camp: c, label: `${c.cp ? 'Rest at the fire' : 'Rest at the bivouac'} · one more reflex`, time: 2 };
    }
    const tag = !!(job && job.t && job.t.kind === 'track'), wheel = !!(job && job.t && job.t.kind === 'flood'), cut = !!(job && job.t && job.t.kind === 'rescue'), open = !!(job && job.t && job.t.kind === 'sample'); // with the bolt cutters; the case with the vials
    if (!job) { if (this.hold) g.hud.progress(null); this.hold = 0; this.holdTask = null; return g.supplies.use(pl, dt, input); }
    { const o = job.t || job.gen || job.camp || job.post; if (this.holdOf !== o) { this.holdOf = o; this.hold = 0; } } // (each is held for from the start)
    if (job.t && !wheel && this.hold > 0) pl.task = { kind: job.t.plant ? 'plant' : cut ? 'cut' : tag ? 'tag' : open ? 'case' : 'phone', t: Math.min(1, this.hold / job.time), time: this.hold, box: open ? g.world.lab.kit : null };
    g.hud.prompt(`<b>Hold E</b> ${job.label}`);
    if (!input.down('KeyE')) { if (this.hold) g.hud.progress(null); this.hold = 0; this.holdTask = null; return true; }
    if (!job.gen && !job.camp && !pl.kneelFor()) return true; // (off his belly first)
    this.holdTask = job.t || null;
    const beat = Math.floor(this.hold / 0.5);
    this.hold += dt;
    if (job.t && job.t.plant) { // setting it, heard as it is done (gear.js SET)
      const at = (x) => this.hold >= x && this.hold - dt < x, A = g.audio, p = pl.pos;
      if (at(SET.pouch)) A.charge('pouch', p, 0.7); if (at(SET.press)) A.cloth();
      for (const [x] of SET.keys) if (at(x)) { A.charge('key', p, 0.9); A.charge('beep', p, 0.22); buzz(8, { kind: 'tap', pri: 0 }); }
      if (at(SET.cover)) A.charge('key', p, 0.7); if (at(SET.arm)) { A.charge('switch', p, 1); buzz(18, { kind: 'tap', pri: 1 }); } if (at(SET.arm + 0.02) || at(SET.arm + 0.16)) A.charge('beep', p, 0.35);
    }
    if (tag) for (const [x, k, v] of [[0.1, 'pouch', 0.7], [1.38, 'key', 1], [1.9, 'switch', 0.8], [2.1, 'beep', 0.35], [2.25, 'beep', 0.35]]) if (this.hold >= x && this.hold - dt < x) { g.audio.charge(k, pl.pos, v); buzz(k === 'key' ? 16 : 7, { kind: 'tap', pri: 0 }); }
    if (cut) for (const [x, k, v] of CUT) if (this.hold >= x && this.hold - dt < x) { g.audio.lock(k, job.t.pos, v); buzz(k === 'strain' ? 14 : 8, { kind: 'tap', pri: 0 }); } // the jaws set, shifted, the handles worked shut
    if (open) { if (!g.world.lab.unpack(pl, this.hold, dt)) this.hold = Math.min(this.hold, 0.05); } // (squarely in front of it first)
    if (job.post) { this.alarms.cutting(job.post, pl, this.hold, dt); g.hud.progress(doing(job.label), this.hold / job.time); if (this.hold >= job.time) { this.hold = 0; g.hud.progress(null); this.alarms.cut(job.post); } return true; }
    if (job.gen) { g.hud.progress(doing(job.label), this.hold / job.time); if (this.hold >= job.time) { this.hold = 0; g.hud.progress(null); this.cutPower(job.gen); } return true; }
    if (Math.floor(this.hold / 0.5) !== beat) job.camp ? g.audio.cloth() : null;
    if (wheel) { const q = job.t.todo().sort((a, b) => a.pos.distanceToSquared(pl.pos) - b.pos.distanceToSquared(pl.pos))[0]; if (q) { const k = 1 - Math.exp(-6 * dt); pl.pos.x += (q.pos.x - pl.pos.x) * k; pl.pos.z += (q.pos.z - pl.pos.z) * k; pl.vel.x = pl.vel.z = 0; g.world.lab.grip(pl, 'spin', q, q.top, true, q.yaw, 0.46, dt); } }
    if (wheel && Math.floor(this.hold / 0.6) !== Math.floor((this.hold - dt) / 0.6)) { g.audio.lock('strain', pl.pos, 0.9); buzz(14, { kind: 'tap', pri: 0 }); }
    if (job.t && !job.t.plant && !cut && !tag && !wheel && !open) { for (const a of TAPS) if (this.hold >= a && this.hold - dt < a) g.audio.phoneTap(); } // fingertips on the phone's screen
    g.hud.progress(doing(job.label.split(' · ')[0]), this.hold / job.time);
    if (this.hold >= job.time) {
      this.hold = 0; g.hud.progress(null);
      if (job.camp) {
        g.audio.cloth();
        pl.startRest(() => { // a few seconds sat at the fire, then patched up and restocked
          g.supplies.gain('rest'); pl.health = pl.maxHealth; pl.wounds = 0; pl.legT = 0; pl.shield = 100; pl.resupply(); pl.grenades = Math.max(pl.grenades, GRENADES); pl.smokes = Math.max(pl.smokes, GRENADES); pl.flashes = Math.max(pl.flashes, GRENADES); pl.c4s = Math.max(pl.c4s, C4S);
          g.hud.toast(`Rested: one more reflex for 30 minutes, wounds treated, plates and ammunition resupplied`, 3); g.audio.heal(); this.store();
        });
      } else if (job.t.plant) {
        const one = job.t.place ? job.t.parts.find((o) => !o.gone && o.pos === job.t.pos) || job.t.todo()[0] : null; if (!one) job.t.armed = true; // (one: of several on one clock, warship.js)
        // the charge stays where the hands left it, its light blinking with every beep
        const held = pl.model.heal && pl.model.heal.c4.group, c4 = makeC4();
        if (held) { held.getWorldPosition(c4.group.position); held.getWorldQuaternion(c4.group.quaternion); c4.group.scale.setScalar(SIZE); }
        else { c4.group.position.copy(pl.pos); }
        g.scene.add(c4.group);
        const halo = new THREE.Sprite(this.glowMat.clone()); halo.material.color.set('#ff2a12'); halo.scale.setScalar(0.07); c4.led.add(halo); c4.cover.rotation.x = -2.0; if (one) { c4.halo = halo; halo.visible = false; c4.led.material = c4.off; job.t.place(one, c4, g); return true; } const fuse = job.t.fuse || FUSE, words = fuse === 20 ? 'twenty' : 'nine'; c4.show('00:' + String(fuse).padStart(2, '0')); c4.halo = halo;
        this.charges.push({ t: job.t, at: g.time + fuse, last: fuse, c4 });
        if (g.mate && g.mate.on) g.mate.say(`Charge set. ${words[0].toUpperCase() + words.slice(1)} seconds. Move!`, true); else g.hud.toast(`Charge set: ${words} seconds`);
      } else if (tag) {
        const t = job.t, q = t.parts.find((o) => !o.gone && o.pos === t.pos) || t.todo()[0]; if (q) t.place(q); const n = t.todo().length;
        if (!n) { this.finish(t); if (g.mate && g.mate.on) g.mate.say('Last beacon is on. Bandit can follow all of it now.', true); } else g.hud.toast(`Beacon is live: ${t.parts.length - n} of ${t.parts.length}`);
      } else if (wheel) {
        const t = job.t, q = t.todo().sort((a, b) => a.pos.distanceToSquared(pl.pos) - b.pos.distanceToSquared(pl.pos))[0]; if (q) t.place(q); const n = t.todo().length; g.audio.metal(pl.pos, 1); if (n) g.hud.toast(`Sea valve open: ${t.parts.length - n} of ${t.parts.length}`);
      } else if (job.t.kind === 'photo') {
        const t = job.t, q = t.parts.find((o) => !o.gone && o.pos === t.pos) || t.todo()[0]; if (q) t.place(q); const n = t.todo().length; if (n) g.hud.toast(`Photographed ${q.name}: ${t.parts.length - n} of ${t.parts.length}`); else this.finish(t);
      } else if (job.t.kind === 'sample') {
        this.finish(job.t); if (g.mate && g.mate.on) g.mate.say('That\'s the one. Whatever you do, don\'t drop it.', true);
      } else if (job.t.kind === 'rescue') {
        g.audio.lock('snap', job.t.pos, 1.2); g.audio.lock('drop', job.t.pos, 0.9, 0.42); buzz([35, 60, 15], { pri: 2 }); this.finish(job.t);
      } else {
        const keys = job.b.tasks.some((t) => t.kind === 'relay'); if (keys) for (const s of job.b.group.members) if (s.alive) g.recon.mark(s); // (with their radio keys one hears where they all are; no other file says where a guard is standing)
        this.finish(job.t); { const [, how, what] = /^(Copy|Download) (?:the )?(.*)$/.exec(job.t.label) || [0, 'Copy', 'files']; g.hud.toast(`${what[0].toUpperCase()}${what.slice(1)} ${how === 'Copy' ? 'copied' : 'downloaded'}${keys ? '. Their radio gives their positions away' : ''}`); }
      }
    }
    return true;
  }

  // ---------------- explosives ----------------
  throwFrag(pl, kind = 'frag') {
    const g = this.g, n = kind === 'smoke' ? 'smokes' : kind === 'flash' ? 'flashes' : 'grenades';
    if (!(pl[n] > 0)) return;
    pl[n]--;
    if (!this.canGeo) { // the smoke and the flashbang: plain canisters
      this.canGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.13, 12);
      this.smokeCanMat = dress(new THREE.MeshStandardMaterial({ color: '#5c6350', roughness: 0.8 }), 'paint', { tile: 0.3 });
      this.flashCanMat = dress(new THREE.MeshStandardMaterial({ color: '#30353a', roughness: 0.5, metalness: 0.5 }), 'paint', { tile: 0.3 });
    }
    const m = kind === 'frag' ? new THREE.Mesh(this.fragGeo, this.fragMat) : new THREE.Mesh(this.canGeo, kind === 'smoke' ? this.smokeCanMat : this.flashCanMat); m.castShadow = true;
    const v = new THREE.Vector3(); this.throwStart(pl, m.position, v); g.scene.add(m);
    this.frags.push({ m, v, t: kind === 'frag' ? 3.2 : kind === 'flash' ? 1.7 : 1.6, kind }); g.audio.swing(); g.audio.click();
    pl.knifeT = 0.45; pl.fireCd = Math.max(pl.fireCd, 0.5);
  }
  // A smoke grenade: a thick grey cloud billows out to some fifteen metres across and hangs for most of a
  // minute (smoke.js). Nobody sees through it, in either direction.
  smoke(p) { this.g.effects.clouds.add(p, this.g); this.noise(p, 25); } // (the pop and the hiss of the can)
  // Is the straight line from a to b through a smoke cloud?
  smokeBlocks(a, b) {
    const L = this.g.effects.clouds.list; if (!L.length) return false;
    for (const c of L) {
      if (c.r < 1.5) continue;
      const r = c.r * 0.85, abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, l2 = abx * abx + aby * aby + abz * abz || 1;
      const t = THREE.MathUtils.clamp(((c.c.x - a.x) * abx + (c.c.y - a.y) * aby + (c.c.z - a.z) * abz) / l2, 0, 1);
      const dx = a.x + abx * t - c.c.x, dy = (a.y + aby * t - c.c.y) * 1.3, dz = a.z + abz * t - c.c.z;
      if (dx * dx + dy * dy + dz * dz < r * r) return true;
    }
    return false;
  }
  // Is there a wall between his eyes and what lies at p, not just something low that it lies behind?
  walled(eye, p) { const P = this.g.physics; for (const up of [0.15, 1.3]) { _d.set(p.x - eye.x, p.y + up - eye.y, p.z - eye.z); const l = _d.length(); if (l < 0.5 || !P.raycast(eye, _d.divideScalar(l), l - 0.2, seeThrough, false)) return false; } return true; }
  // A flashbang: a blinding light and a deafening bang. Any enemy near it is blind and helpless for a few
  // seconds, unless a wall is in between. It hurts nobody.
  // A shot fired in the dark lights up its surroundings for a blink: walls, ground, the shooter. One light, the
  // flashbang's own (so nothing new to draw), on the latest shot near the camera, never over a flashbang.
  muzzleLight(p) {
    const g = this.g;
    if (this.flashT > 0 || p.distanceToSquared(g.camera.position) > 70 * 70) return;
    if (!this.flashLight) { this.flashLight = new THREE.PointLight('#fff6e8', 0, 40, 1.6); g.scene.add(this.flashLight); }
    this.flashLight.position.copy(p); this.flashLight.color.set('#ffb35c'); this.flashLight.distance = 16; this.mzT = 0.06;
  }
  flash(p) {
    const g = this.g;
    g.audio.explosion(p);
    g.effects.burst(p.clone().setY(p.y + 0.2), new THREE.Vector3(0, 1, 0), 0xdddddd, 8);
    if (!this.flashLight) { this.flashLight = new THREE.PointLight('#fff6e8', 0, 40, 1.6); g.scene.add(this.flashLight); }
    this.flashLight.position.copy(p).setY(p.y + 0.5); this.flashT = 0.22; this.flashLight.color.set('#fff6e8'); this.flashLight.distance = 40;
    this.noise(p, 120, true);
    const seen = (eye, range) => {
      const d = eye.distanceTo(p); if (d > range) return 0;
      _d.copy(p).sub(eye).divideScalar(d || 1);
      if (d > 1 && g.physics.raycast(eye, _d, d - 0.4, seeThrough, false)) return 0; // behind a wall
      return 1;
    };
    // anyone close is out of it for five seconds: blind, ears ringing, crouched with an arm across his eyes
    for (const b of g.bots) {
      if (!b.alive || b.reserve || b.grab) continue;
      b.eye(_o); const d = _o.distanceTo(p);
      if (d > 14 || (d > 2 && !seen(_o, 14) && (d > 6 || this.walled(_o, p)))) continue; // a wall in between spares him; close by, something low does not
      b.flashT = 5;
      b.shout(['Ahh! My ears!', "Argh, I can't see!", 'My eyes! My eyes!', "I can't hear anything!"], true);
    }
    // (never the player or the one with him: it is only ever his own, and being blinded by it is no fun)
  }
  updateFlash(dt) {
    if (this.flashLight) {
      this.flashT = Math.max(0, (this.flashT || 0) - dt); this.mzT = Math.max(0, (this.mzT || 0) - dt);
      this.flashLight.intensity = this.flashT > 0 ? 300 * (this.flashT / 0.22) ** 2 : this.mzT > 0 ? 70 * (this.mzT / 0.06) : 0;
      if (this.flashT <= 0 && this.mzT <= 0) {
        // out, though always there (torch.js); or, after dark, lent to the wood fire he is near
        this.flashLight.distance = 0.001; const g = this.g, c = g.camera.position, dark = 1 - Math.min(1, (g.tod && g.tod.light) ?? 1); let near = null, bd = 50 * 50;
        if (dark > 0.3) for (const h of g.world.hearths || []) { const d = h.distanceToSquared(c); if (d < bd) { bd = d; near = h; } }
        if (near) { const L = this.flashLight, t = g.time; L.position.copy(near); L.position.x += Math.sin(t * 7.3) * 0.05; L.position.y += Math.sin(t * 9.1) * 0.06; L.color.set('#ff8a3a'); L.distance = 15; L.intensity = 17 * dark * (1 + 0.1 * Math.sin(t * 11) + 0.08 * Math.sin(t * 17.3 + 1) + 0.07 * Math.sin(t * 5.1)) * Math.min(1, (50 - Math.sqrt(bd)) / 12); }
      }
    }
  }
  // The terminals with the intel on them: two monitors, lit, one with the files open on the desktop, the
  // other a file transfer that fills while E is held and reads complete once it is copied.
  updateIntel() {
    const g = this.g;
    if (!this.intel) {
      this.intel = [];
      for (const b of this.bases) for (const t of b.tasks) {
        if (t.kind !== 'hack' || !t.screen) continue;
        const S = t.screen, grp = new THREE.Group(); grp.position.set(S.x, S.y, S.z); grp.rotation.y = S.yaw; g.scene.add(grp);
        const mk = (x) => {
          const cv = document.createElement('canvas'); cv.width = 512; cv.height = 336;
          const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
          const m = new THREE.Mesh(new THREE.PlaneGeometry(0.53, 0.35), new THREE.MeshBasicMaterial({ map: tex, color: '#e2e2e2' }));
          m.position.set(x, 1.14, -0.165); grp.add(m);
          return { cv, x: cv.getContext('2d'), tex };
        };
        const it = { t, b, grp, docs: mk(-0.5), copy: mk(0.15), pct: -1 };
        this.drawDocs(it); this.intel.push(it);
      }
    }
    for (const it of this.intel) {
      const d = Math.hypot(it.grp.position.x - g.camera.position.x, it.grp.position.z - g.camera.position.z);
      it.grp.visible = d < 120 && !(it.b.poi.ship && g.world.ship.down); // (gone down with her)
      if (!it.grp.visible) continue;
      const pct = it.t.done ? 100 : this.holdTask === it.t ? Math.min(99, Math.floor(this.hold / 4 * 100)) : 0;
      if (pct !== it.pct) { it.pct = pct; this.drawCopy(it); }
    }
  }
  drawDocs(it) {
    const x = it.docs.x, W = 512, H = 336, R = mulberry(it.b.name.length * 97 + 13);
    const gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#1b2a36'); gr.addColorStop(1, '#2f4a52'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
    x.fillStyle = '#151a20'; x.fillRect(0, H - 22, W, 22); x.fillStyle = '#4aa3df'; x.beginPath(); x.arc(14, H - 11, 6, 0, 7); x.fill();
    x.fillStyle = '#e6e9ee'; x.font = '12px Arial'; x.fillText('06:42', W - 46, H - 7);
    // a scanned map with routes and the patrol schedule beside it
    x.fillStyle = '#f2f3f5'; x.fillRect(14, 12, 300, 290); x.fillStyle = '#dfe4ea'; x.fillRect(14, 12, 300, 18);
    x.fillStyle = '#333'; x.font = '11px Arial'; x.fillText(`${it.b.name.toUpperCase().replace(/ /g, '_')}_SECTOR_OVERLAY.pdf`, 20, 25);
    x.fillStyle = '#c9cfb6'; x.fillRect(22, 38, 284, 256);
    x.strokeStyle = 'rgba(80,90,70,0.35)'; x.lineWidth = 1;
    for (let i = 0; i < 9; i++) { x.beginPath(); for (let k = 0; k <= 30; k++) { const px = 22 + k * 9.5, py = 50 + i * 28 + Math.sin(k * 0.4 + i) * 9 + R() * 3; k ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); } // contours
    x.strokeStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(22 + i * 35.5, 38); x.lineTo(22 + i * 35.5, 294); x.moveTo(22, 38 + i * 32); x.lineTo(306, 38 + i * 32); x.stroke(); }
    x.strokeStyle = '#c0392b'; x.lineWidth = 2.5; x.setLineDash([6, 4]); x.beginPath(); x.moveTo(40, 270); for (let i = 1; i < 6; i++) x.lineTo(40 + i * 50 + R() * 20, 270 - i * 40 + R() * 30); x.stroke(); x.setLineDash([]);
    x.strokeStyle = '#1f5fa8'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { const cx = 60 + R() * 220, cy = 70 + R() * 200; x.strokeRect(cx - 7, cy - 7, 14, 14); x.fillStyle = '#1f5fa8'; x.font = 'bold 10px Arial'; x.fillText(['OP-1', 'CP-2', 'LZ', 'FOB'][i], cx + 9, cy + 4); }
    // the schedule
    x.fillStyle = '#f2f3f5'; x.fillRect(324, 12, 176, 290); x.fillStyle = '#dfe4ea'; x.fillRect(324, 12, 176, 18);
    x.fillStyle = '#333'; x.font = '11px Arial'; x.fillText('PATROL_ROTA.xlsx', 330, 25);
    x.font = '10px Consolas, monospace';
    for (let i = 0; i < 18; i++) {
      if (i % 2) { x.fillStyle = '#e9edf1'; x.fillRect(326, 34 + i * 14, 172, 14); }
      x.fillStyle = i === 0 ? '#1f7244' : '#333';
      x.fillText(i === 0 ? 'TIME  UNIT    ROUTE' : `${String(i + 5).padStart(2, '0')}:${R() < 0.5 ? '00' : '30'}  ${['ALPHA', 'BRAVO', 'CHARLIE', 'DELTA'][Math.floor(R() * 4)].padEnd(8)}${['N-GATE', 'RIDGE', 'PASS', 'DEPOT', 'MAST'][Math.floor(R() * 5)]}`, 330, 45 + i * 14);
    }
    x.fillStyle = '#b3261e'; x.font = 'bold 11px Arial'; x.fillText('CORVANE // RESTRICTED', 344, 296);
    it.docs.tex.needsUpdate = true;
  }
  drawCopy(it) {
    const x = it.copy.x, W = 512, H = 336, p = it.pct, done = p >= 100;
    x.fillStyle = '#0d1b24'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#151a20'; x.fillRect(0, H - 22, W, 22); x.fillStyle = '#4aa3df'; x.beginPath(); x.arc(14, H - 11, 6, 0, 7); x.fill();
    // file browser behind
    x.fillStyle = '#e9ecef'; x.fillRect(12, 12, 488, 290); x.fillStyle = '#d5dbe1'; x.fillRect(12, 12, 488, 20);
    x.fillStyle = '#333'; x.font = '11px Arial'; x.fillText('\\\\SRV-01\\ops\\restricted', 20, 26);
    const files = ['net_keys_current.key', 'patrol_rota.xlsx', 'sector_overlay.pdf', 'contact_log.db', 'shipment_lots_1-4.docx', 'callsigns.txt', 'sat_pass_times.csv', 'detainees.xlsx'];
    x.font = '11px Arial';
    files.forEach((f, i) => { x.fillStyle = i % 2 ? '#f6f7f8' : '#eef1f4'; x.fillRect(14, 36 + i * 18, 484, 18); x.fillStyle = '#e0b040'; x.fillRect(20, 40 + i * 18, 12, 10); x.fillStyle = '#333'; x.fillText(f, 40, 49 + i * 18); x.fillStyle = '#888'; x.fillText(`${(37 + i * 211) % 900 + 40} KB`, 400, 49 + i * 18); });
    // the copy dialog in front
    const dx = 70, dy = 120, dw = 372, dh = 150;
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(dx + 4, dy + 5, dw, dh);
    x.fillStyle = '#fbfbfc'; x.fillRect(dx, dy, dw, dh); x.fillStyle = '#dfe4ea'; x.fillRect(dx, dy, dw, 22);
    x.fillStyle = '#30343a'; x.font = '12px Arial'; x.fillText(done ? 'Copy complete' : p > 0 ? `${p}% complete` : 'Phone connected', dx + 8, dy + 15);
    x.fillStyle = '#222'; x.font = '13px Arial';
    x.fillText(done ? '8 items copied to PHONE (E:)' : p > 0 ? 'Copying 8 items from restricted to PHONE (E:)' : 'Device PHONE (E:) ready', dx + 14, dy + 48);
    x.fillStyle = '#d6dadf'; x.fillRect(dx + 14, dy + 64, dw - 28, 20);
    x.fillStyle = done ? '#2e9c4a' : '#2f7fd1'; x.fillRect(dx + 14, dy + 64, (dw - 28) * p / 100, 20);
    x.fillStyle = '#555'; x.font = '11px Arial';
    x.fillText(done ? 'You can now disconnect the device.' : p > 0 ? `Name: ${files[Math.min(7, Math.floor(p / 12.5))]}` : padText('Hold E to copy the files'), dx + 14, dy + 104);
    if (p > 0 && !done) x.fillText(`Time remaining: about ${Math.max(1, Math.ceil((100 - p) / 25))} seconds`, dx + 14, dy + 122);
    it.copy.tex.needsUpdate = true;
  }
  // A soldier lobs one at where they think the player is: high enough to clear cover, a little off.
  enemyFrag(s, at) {
    const g = this.g, m = new THREE.Mesh(this.fragGeo, this.fragMat); m.castShadow = true;
    m.position.set(s.pos.x, s.pos.y + 1.7, s.pos.z); g.scene.add(m);
    const tx = at.x + (Math.random() - 0.5) * 5, tz = at.z + (Math.random() - 0.5) * 5, ty = g.world.floorAt(tx, tz, at.y) + 0.2;
    const d = Math.hypot(tx - m.position.x, tz - m.position.z), T = clamp(d / 14, 0.9, 1.8);
    const v = new THREE.Vector3((tx - m.position.x) / T, (ty - m.position.y + 0.5 * 16 * T * T) / T, (tz - m.position.z) / T);
    this.frags.push({ m, v, t: T + 1.5 + Math.random() * 0.8, enemy: true });
    this.enemyFragAt = g.time;
  }
  // Where a spent case or a grenade leaves the hand, and how fast.
  throwStart(pl, p, v) {
    this.g.camera.getWorldDirection(_d);
    pl.eye(p).addScaledVector(_d, 0.5);
    const s = Math.hypot(_d.x, _d.z) || 1; // from the right hand
    p.x -= _d.z / s * 0.3; p.z += _d.x / s * 0.3; p.y -= 0.3;
    v.copy(_d).multiplyScalar(26); v.y += 4;
  }
  throwCase(pl) {
    const g = this.g, m = new THREE.Mesh(caseGeo(), this.caseMat), v = new THREE.Vector3(); m.castShadow = true;
    this.throwStart(pl, m.position, v); m.rotation.y = Math.random() * 6.3; g.scene.add(m);
    this.frags.push({ m, v, t: 10, coin: true, rang: false }); g.audio.swing();
    pl.knifeT = 0.45; pl.fireCd = Math.max(pl.fireCd, 0.8);
  }
  // It tinkles where it lands: only the closest guard on foot comes over to see what it was, so one can be
  // drawn away from the others. (Tower guards stay at their posts.)
  lure(p, coin = null) {
    let best = null, bd = LURE.range;
    for (const b of this.g.bots) {
      if (!b.alive || b.reserve || b.state === 'combat' || b.grab || b.yields || b.orders.type === 'tower' || Math.abs(b.pos.y - p.y) > 9) continue;
      const d = Math.hypot(b.pos.x - p.x, b.pos.z - p.z);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) best.lure(p, coin);
    return best;
  }
  showArc() {
    const g = this.g, pl = g.player, held = pl.held();
    const on = this.arc.visible = (pl.fragAim || pl.coinAim && !!held && (held.kind === 'coin' || held.kind === 'throw')) && pl.alive && pl.mode === 'ground' && !pl.riding && !pl.vault && !pl.finisher && !g.recon.drone.on;
    this.arcEnd.visible = false;
    if (!on) return;
    for (const m of this.arcMats) m.resolution.set(innerWidth, innerHeight); // line widths in CSS pixels
    const pts = this.arcPts, p = _arcP, v = _arcV, dt = 0.03, c4 = !pl.fragAim && held.id === 'c4', mark = (hit) => { this.arcEnd.visible = true; this.arcEnd.position.copy(hit.point).addScaledVector(hit.normal, 0.04); this.arcEnd.quaternion.setFromUnitVectors(_fwd, hit.normal); this.arcEnd.scale.setScalar(Math.max(c4 ? 0.6 : 1, hit.point.distanceTo(g.camera.position) / 20)); };
    if (c4) { const h = this.c4.near(pl); if (h) { this.arc.visible = false; mark(h); return; } this.c4.start(pl, p, v); } else this.throwStart(pl, p, v); // (C4 within reach goes right where he looks: the ring alone)
    let n = 0;
    while (n < ARC) {
      v.y -= 16 * dt;
      const sp = v.length(), hit = (c4 ? this.c4.cast(p, _arcD.copy(v).divideScalar(sp), sp * dt + 0.05) : g.physics.raycast(p, _d.copy(v).divideScalar(sp), sp * dt + 0.05, slim));
      if (hit) {
        mark(hit);
        pts[n * 3] = hit.point.x; pts[n * 3 + 1] = hit.point.y; pts[n * 3 + 2] = hit.point.z; n++; // the line runs right into the ring
        break;
      }
      p.addScaledVector(v, dt); pts[n * 3] = p.x; pts[n * 3 + 1] = p.y; pts[n * 3 + 2] = p.z; n++;
      if (!c4) { const lv = g.world.waterLevel(p.x, p.z, p.y); if (p.y < lv) { mark({ point: _splash.set(p.x, lv, p.z), normal: UPWARD }); break; } } // (into the water: it goes no further)
    }
    // one segment between each pair of points, leaving out the first two right at the hand
    const buf = this.arcSeg.attributes.instanceStart.data, a = buf.array; let k = 0;
    for (let j = 2; j < n - 1; j++) for (let e = 0; e < 6; e++) a[k++] = pts[(j + (e >= 3 ? 1 : 0)) * 3 + (e % 3)];
    buf.needsUpdate = true; this.arcSeg.instanceCount = Math.max(0, n - 3);
  }
  // is there a clear line from this point (a grenade) to the player's body or eyes? The same test a blast
  // makes before it hurts him (see explode)
  inSight(p) {
    const g = this.g, o = _sight.copy(p); o.y += 0.25;
    for (const t of [g.player.pos.clone().setY(g.player.pos.y + 1.1), g.camera.position]) {
      const dir = _sightD.copy(t).sub(o), d = dir.length(); if (d < 1) return true;
      if (!g.physics.raycast(o, dir.multiplyScalar(1 / d), d - 0.3, seeThrough, false)) return true;
    }
    return false;
  }
  // What marks a thing on the ground: a small flashing light that always faces you and stays the same size on screen however
  // far off it is. Yellow on a spent case, red on a live grenade (but not through a wall: there it can do no harm).
  beacon(f) {
    if (!this.orbTex) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64); this.orbTex = new THREE.CanvasTexture(c); this.orbTex.colorSpace = THREE.SRGBColorSpace;
    }
    const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.orbTex, color: f.coin ? '#ffd23f' : '#ff2d1e', transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false, fog: false }));
    o.scale.set(0.028, 0.028, 1); o.renderOrder = 999; o.position.copy(f.m.position); o.position.y += 0.1; f.losT = 0;
    this.g.scene.add(o); f.orb = o;
  }
  dropOrb(f) { if (!f.orb) return; f.orb.removeFromParent(); f.orb.material.dispose(); f.orb = null; }
  updateFrags(dt) {
    const g = this.g;
    for (let i = this.frags.length - 1; i >= 0; i--) {
      const f = this.frags[i], p = f.m.position;
      f.t -= dt; f.v.y -= (f.grav ?? 16) * dt; if (f.coin && !f.still) f.m.rotation.x += dt * 14;
      // into the water: a splash, and it sinks. A case is lost, a smoke or a flash is drowned, a grenade goes up in a spout (below)
      const lv = g.world.waterLevel(p.x, p.z, p.y);
      if (!f.wet && p.y < lv - 0.05) { f.wet = true; f.v.multiplyScalar(0.2); f.grav = 3; _splash.set(p.x, lv, p.z); g.audio.splash(_splash, 0.45); g.effects.wallow(_splash, 0.15); if (f.coin || f.kind && f.kind !== 'frag') f.t = Math.min(f.t, 1.5); this.dropOrb(f); }
      const sp = f.v.length();
      if (sp > 0.3 && !f.still) {
        _d.copy(f.v).divideScalar(sp);
        const hit = g.physics.raycast(p, _d, sp * dt + 0.08, slim);
        if (hit) {
          p.copy(hit.point).addScaledVector(hit.normal, 0.08);
          f.v.addScaledVector(hit.normal, -2 * f.v.dot(hit.normal)).multiplyScalar(hit.normal.y > 0.6 ? 0.42 : 0.5);
          // the player's own grenades land dead where the arc showed: no bounce, no roll; off a wall they drop straight down
          if (f.kind && !f.enemy) {
            if (hit.normal.y > 0.6) { f.still = true; f.v.set(0, 0, 0); p.copy(hit.point).addScaledVector(hit.normal, 0.05); }
            else f.v.set(0, Math.min(0, f.v.y), 0);
          }
          if (f.wet) { f.still = true; f.v.set(0, 0, 0); }
          else if (f.coin) {
            if (hit.normal.y > 0.6) { f.landed = true; if (!f.orb && !f.shown) this.beacon(f); f.v.multiplyScalar(0.7); if (sp < 2.5) { f.still = true; f.m.rotation.x = Math.PI / 2; p.copy(hit.point).addScaledVector(hit.normal, 0.008); } }
            if (!f.rang) { f.rang = true; f.t = 30; g.audio.casing(p); f.lurer = this.lure(p, f); } // lies there a while, or until the man who heard it has picked it up
          } else {
            if (f.kind !== 'smoke' && hit.normal.y > 0.6) { f.landed = true; if (!f.orb) this.beacon(f); } // down: mark where it will go off
            if (sp > 2.5) g.audio.clink(p);
          }
        } else p.addScaledVector(f.v, dt);
      }
      // one coming in: Two calls it (without him, only what the player could see for himself is said)
      if (f.enemy && !f.warned && g.player.alive && p.distanceTo(g.player.pos) < 10 && (g.mate.on || this.inSight(p))) { f.warned = true; if (g.mate.on) g.mate.say(['Grenade! Move!', 'Frag! Get clear!', 'Grenade, close! Go!'][(Math.random() * 3) | 0], true, true); else g.hud.warn('Grenade!'); }
      if (f.kind !== 'frag' && f.kind && !f.coin && !f.still && sp > 0.3) f.m.rotation.z += dt * sp; // a canister tumbles in flight
      if (!f.orb && !f.coin && !f.wet && f.kind !== 'smoke' && f.t < 1) this.beacon(f); // about to go off in the air
      if (f.coin && f.orb && (f.shown = (f.shown || 0) + dt) > 7) this.dropOrb(f); // (seven seconds are enough to see where it landed; the case itself lies on)
      if (f.orb) {
        f.orb.position.copy(p); f.orb.position.y += 0.1; f.orb.material.opacity = (g.time * 1.6) % 1 < 0.55 ? 1 : 0.15; // flashing
        if (!f.coin && (f.losT -= dt) <= 0) { f.losT = 0.15; f.orb.visible = this.inSight(p); }
      }
      if (f.coin && f.t < 1 && f.lurer && f.lurer.alive && f.lurer.coin === f && f.lurer.state === 'suspect') f.t = 1; // (somebody is on his way to it)
      if (f.t <= 0 || f.taken) {
        f.m.removeFromParent(); this.frags.splice(i, 1); this.dropOrb(f);
        if (f.coin || f.wet && f.kind && f.kind !== 'frag') continue; // (the men's own have no kind)
        if (f.wet) { p.y = Math.max(p.y, lv); g.effects.waterspout(p, 0.4); g.audio.splash(p, 1); this.explode(p.clone(), 7, 170, f.enemy ? null : g.player); }
        else if (f.kind === 'smoke') this.smoke(p.clone()); else if (f.kind === 'flash') this.flash(p.clone()); else { g.wreckage.scrape(p); this.explode(p.clone(), 8, 170, f.enemy ? null : g.player); }
      }
    }
    for (let i = this.charges.length - 1; i >= 0; i--) {
      const c = this.charges[i];
      // the timer counts down as such timers do: the same short beep every second, twice a second for the last three, its
      // display and its lamp in step; then nothing but the charge itself
      const left = c.at - g.time, at = c.c4 ? c.c4.group.position : c.t.pos, tick = left > 3 ? Math.ceil(left) : Math.ceil(left * 2) / 2;
      if (tick < c.last && left > 0.05) { c.last = tick; g.audio.charge('beep', at, 0.8); c.lit = g.time + 0.09; if (c.c4) c.c4.show('00:' + String(Math.ceil(left)).padStart(2, '0')); }
      if (c.c4) { c.c4.led.material = g.time < c.lit ? c.c4.on : c.c4.off; c.c4.halo.visible = g.time < c.lit; }
      if (g.time < c.at) continue;
      this.charges.splice(i, 1);
      if (c.c4) { c.c4.group.removeFromParent(); c.c4.dispose(); }
      this.goUp(c.t, c.t.pos);
      this.finish(c.t);
    }
    for (let i = this.chain.length - 1; i >= 0; i--) { // the next of several, set off by the one before
      const c = this.chain[i]; if (g.time < c.at) continue;
      const q = c.t.parts.find((o) => !o.gone); if (q) { q.gone = true; this.goUp(c.t, q.pos); q.blow(false); }
      if (c.t.parts.some((o) => !o.gone)) c.at = g.time + 0.55; else this.chain.splice(i, 1);
    }
    tend(g.time); const cam = g.camera.position;
    for (let i = this.burning.length - 1; i >= 0; i--) {
      const b = this.burning[i];
      if (g.time > b.until) { this.burning.splice(i, 1); continue; }
      if ((b.t -= dt) <= 0 && cam.distanceToSquared(b.p) < 200 * 200) { b.t = g.time > b.slow ? 0.4 : 0.14; g.effects.smoke(b.p); }
    }
  }
  goUp(t, at) { const p = at.clone(); p.y += 1.5; this.explode(p, t.blast, 260); this.burning.push({ p: p.clone(), until: this.g.time + (t.hulk ? 50 : 6), slow: this.g.time + 6, t: 0 }); }
  explode(p, radius, power, by = this.g.player) { // by: whose doing it is (nobody's: a grenade of their own)
    const g = this.g;
    g.effects.explosion(p, radius / 8); g.audio.explosion(p);
    this.traffic.blast(p, radius, by); if (g.wolf) g.wolf.blast(p, radius);
    for (const h of this.helis || []) h.blast(p, radius, power);
    this.noise(p, 140, true); const from = p.clone(); from.y += 0.15; // (clear of the floor it lies on, or that would not count as something in between)
    for (const a of g.actors) {
      if (!a.alive || a.mode !== 'ground') continue;
      a.chest(_o); const d = _o.distanceTo(p);
      if (d > radius) continue;
      _d.copy(_o).sub(p).divideScalar(d || 1);
      if (d > 1 && g.physics.raycast(from, _d.copy(_o).sub(from).normalize(), d - 0.3, seeThrough, false)) continue; // something solid in between
      const dmg = Math.round(power * (1 - d / radius) ** 1.2);
      if (a.isPlayer) a.takeRaw(Math.min(90, dmg), 'blast'); else a.takeDamage(dmg, by, false, p, 'blast');
    }
    const d = g.player.pos.distanceTo(p); if (d < 45) g.player.shakeT = Math.max(g.player.shakeT, 0.45 * (1 - d / 45));
    // close enough and the blast rings the ears and blurs the eyes for a while (not through a floor or a wall that is still standing, unless he is right behind it)
    if (d < radius * 2 && g.player.alive && !parted(p, g.player.pos)) { g.player.chest(_o); const l = _o.distanceTo(p), shut = l > 1 && !!g.physics.raycast(from, _d.copy(_o).sub(from).normalize(), l - 0.3, seeThrough, false), k = Math.min(1, 1.15 - d / (radius * 2)) * (shut ? 0.5 : 1); if (!shut || l < 3) g.player.dazeT = Math.max(g.player.dazeT || 0, 1 + k * 4); if (!shut || l < 7) g.audio.concuss(k); }
  }

  // ---------------- vehicles ----------------
  spawnVehicles() {
    const g = this.g; this.vehicles = [];
    const add = (x, z, yaw, c) => { const v = new Car(g, new THREE.Vector3(x, g.physics.groundAt(x, z, g.world.heightAt(x, z) + 1, 1), z), yaw, c); v.park(); this.vehicles.push(v); return v; };
    for (const b of this.bases) b.cars = b.vehicles.map((v) => ({ v: add(v.x, v.z, v.yaw, g.world.biomeId(v.x, v.z) === 'desert' ? 'tan' : 'olive'), x: v.x, z: v.z, yaw: v.yaw }));
    for (const p of g.world.pois) if (p.cp) for (const v of p.cp.vehicles) add(v.x, v.z, v.yaw, 'green').friendly = true;
    // the helicopters on the pads, for as long as they are still theirs
    this.helis = []; this.c4 = new Charges(g, this); this.over = new Overflight(g, this);
    this.air = new AirDefence(g, this);
    this.lamps = new Lamps(g); this.sweep = new Searchlights(g); this.lights = new Lights(g, this); this.heat = new Heat(g);
    this.alarms = new Alarms(g, this); this.radio = new Radio(g, this);
    for (const b of this.bases) if (b.ride) this.newHeli(b.ride);
    for (const b of this.bases) for (const t of b.tasks) if (t.kind === 'heli' && t.mesh) { t.home = t.pos.clone(); if (t.done && !t.burnt) continue; const h = new Helicopter(g, t); this.helis.push(h); this.vehicles.push(h); if (t.done) h.wreck(false, true); } // (its burnt-out hull is still there after a break)
    for (const p of g.world.pois) { // and one by the road at each village
      if (!['cabins', 'farm', 'lodge'].includes(p.type)) continue;
      for (let i = 0; i < 90; i++) { // (as even a spot as there is: the harder it is to find, the less is asked)
        const a = g.rng() * Math.PI * 2, x = p.x + Math.cos(a) * (p.r + 3), z = p.z + Math.sin(a) * (p.r + 3), y = g.world.heightAt(x, z);
        if (g.world.inWater(x, z, y) || g.physics.blockedAt(x, z, y, 3) || g.world.unevenAt(x, z) > 0.5 + i * 0.02) continue;
        add(x, z, a, 'tan'); break;
      }
    }
  }
  nearestVehicle(p) { let best = null, bd = 99; for (const v of this.vehicles) { if (v.dead || v.manned) continue; const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z); if (d < (v.enterR || 3.4) && d < bd && Math.abs(v.pos.y - p.y) < 1.8) { bd = d; best = v; } } return best; }

  // ---------------- each frame ----------------
  update(dt) {
    const g = this.g, pl = g.player, t = g.time;
    this.save.time += dt;
    if ((this.saveT += dt) > 20) { this.saveT = 0; this.store(); }
    this.pathBudget = 2;
    for (const gr of this.groups) gr.update(t, dt);
    this.updatePower(dt); if (g.world.berth) g.world.berth.update(dt, g); if (g.world.toc) g.world.toc.update(dt, g); if (g.world.rigs) g.world.rigs.update(dt, g); if (g.world.lab) g.world.lab.update(dt, g); if (g.world.mine) g.world.mine.update(dt, g); if (g.world.ship) g.world.ship.update(dt, g); this.heat.update(dt);
    if (this.seas) this.seas.update(dt);
    // far-off soldiers sleep; the ones in between think in longer steps
    this.n = (this.n || 0) + 1;
    const cam = pl.pos;
    g.bots.forEach((b, i) => {
      if (b.mode === 'off') return;
      const dx = b.pos.x - cam.x, dz = b.pos.z - cam.z, d2 = dx * dx + dz * dz;
      const nap = b.deck ? 440 : SLEEP; // (out on the water a man is seen from further off)
      if (d2 > nap * nap && !(b.alive ? b.group.hot : b.deadT < 2)) { // (killed from that far off, he falls first)
        if (b.model.root.visible) b.model.root.visible = false; if (b.icon) b.icon.visible = false; b.lag = 0; if (!b.alive) b.deadT += dt; return; }
      b.lag = Math.min(0.2, (b.lag || 0) + dt);
      if (d2 > 110 * 110 && (this.n + i) % (dt < 0.02 ? 4 : 2)) return;
      // (on a phone those past 60 m move at half the rate, save down the sights and while getting in or out of something)
      if (PHONE && d2 > 60 * 60 && !pl.ads && !b.script && (this.n + i) % 2) return;
      b.update(b.lag); b.lag = 0; stir(b.model.root); // (last: his places may be asked for halfway through)
    });
    // fresh patrols take over from the ones that were wiped out, once nobody is around to see
    if (this.n % 120 === 60) this.refill(); if (this.n % 20 === 7) this.updateSecure();
    if (this.n % 120 === 0) for (const gr of this.groups) {
      if (!gr.road || gr.members.some((s) => s.alive) || t - gr.wipedAt < 240) continue;
      const a = gr.members[0].slot.at; if (Math.hypot(a.x - cam.x, a.z - cam.z) > 230) for (const s of gr.members) this.muster(s);
    }
    for (const v of this.vehicles) if (v !== pl.ride) v.idle(dt);
    this.air.update(dt); this.sweep.update(dt); this.lamps.update(dt); this.alarms.update(dt); this.radio.update(dt);
    this.over.update(dt); if (pl._fast) pl._fast.update(dt);
    // the loudest rotor about
    let hb = null, hk = 0;
    for (const h of this.helis) { if (h.rpm <= 0) continue; const k = h.rpm / (1 + h.pos.distanceTo(pl.pos) / 60); if (k > hk) { hk = k; hb = h; } }
    const sh = pl.ship; if (sh && sh.on) g.audio.setHeli(sh.pos, 1, sh.load, sh.loud); // (the one that is dropping him off)
    else if (g.extract && g.extract.on && 1 / (1 + g.extract.pos.distanceTo(pl.pos) / 60) > hk) g.audio.setHeli(g.extract.pos, 1, g.extract.work, g.extract.loud); // (the one that fetches a prisoner)
    else g.audio.setHeli(hb && hb !== pl.ride ? hb.pos : null, hb ? hb.rpm : 0, hb ? Math.min(1, hb.speed / 40 + Math.abs(hb.vel.y) / 8) : 0);
    if (!(pl.riding && pl.ride.heli)) Helicopter.hideHud();
    this.traffic.update(dt); this.prisoners.update(dt);
    // an engine carries
    if (pl.riding && (Math.abs(pl.ride.speed) > 2 || pl.ride.heli && pl.ride.rpm > 0.5) && (this.engT = (this.engT || 0) - dt) <= 0) { this.engT = 1.2; const h = pl.ride.heli ? 70 * (1 - (pl.pos.y - this.g.world.heightAt(pl.pos.x, pl.pos.z)) / 40) : 32; if (h > 5) this.noise(pl.pos, h); } // (a helicopter high up is nothing new here, they have their own: only one right down among them brings anybody to look)
    if (pl.chute === 'rope' && (this.engT = (this.engT || 0) - dt) <= 0) { this.engT = 1.2; const h = pl._fast.h, q = h ? 70 * (1 - (h.pos.y - this.g.world.topAt(h.pos.x, h.pos.z)) / 40) : 0; if (q > 5) this.noise(pl.pos, q); } // (and just as far while he is on its rope)
    for (const b of this.bases) if (b.poi.deep) for (const k of b.tasks) if (k.tick) k.tick(t); // (the beacons' lamps)
    this.c4.update(dt); this.updateFrags(dt); this.showArc(); g.effects.clouds.update(dt, g); this.updateFlash(dt); this.updateIntel();
    // a site he has been close to: where its alarm posts are goes on the map
    for (const b of this.bases) if (!b.scouted && Math.hypot(b.poi.x - cam.x, b.poi.z - cam.z) < b.poi.half + 70) b.scouted = true;
    // the reinforcements called without the relay, arriving at last
    const due = this.response.due; if (due && t >= due.t) this.sendResponse(due.group);
    // J opens the card (news first, otherwise the briefing for the site in hand) and closes it again. With no mission active it
    // brings up the map to pick one
    if (g.input.hit('KeyJ') && !g.hud.mapOpen) { if (!(this.cardT > 0) && !this.pending && !this.focus() && this.open()) { g.hud.toggleMap(); return; } if (this.cardT > 0) this.cardT = 0; else { const b = this.focus(); this.showCard(this.pending || (b ? 'brief:' + b.name : 'intro')); this.pending = null; } }
    if (!pl.alive) this.cardT = 0;
  }
  // ---------------- story cards ----------------
  // key: 'intro', 'brief:<base>' or 'debrief:<base>'; stays up long enough to read
  // something new to read: say so, and J brings it up
  brief() { const b = this.current(); if (b) this.notify('brief:' + b.name); }
  teaches() { return !this.save.taught && !this.save.cleared.length; } // the first time on the ground: tutorial.js
  notify(key) {
    this.pending = key;
    const what = key === 'intro' ? 'Mission orders' : key.startsWith('debrief') ? 'New intelligence' : 'Site briefing';
    setTimeout(() => this.g.hud.toast(fingers() ? `${what}: tap OBJECTIVES to read` : `${what}: press J to read`, 5), key === 'intro' ? 2500 : 900);
  }
  showCard(key) {
    const h = this.cardHTML(key);
    if (!h) return;
    this.cardKey = key; html(this.cardEl, h);
    this.cardEl.classList.remove('show'); void this.cardEl.offsetWidth; this.cardEl.classList.add('show');
    this.cardT = Infinity; // open until J is pressed again
  }
  cardHTML(key) {
    const [kind, name] = key.split(':'), done = this.bases.filter((x) => x.won).length, foot = fingers() ? '<small>Drag to scroll &nbsp;·&nbsp; tap to close</small>' : padKeys(PAD.on ? `<small>${this.g.pad.card() ? glyphs('{UP} {DOWN} scroll &nbsp;·&nbsp; ') : ''}<b>M</b> close</small>` : '<small><b>J</b> close</small>');
    const par = (a) => a.map((t) => `<p>${t}</p>`).join('');
    if (kind === 'intro') return `<em class="tag">${INTRO.tag}</em><h3>${INTRO.title}</h3>${par(INTRO.body)}<p class="sign">${INTRO.sign}</p>${foot}`;
    const b = this.bases.find((x) => x.name === name), s = site(name);
    if (!b || !s) return '';
    if (kind === 'debrief') return `<em class="tag">${OP} // DEBRIEF</em><h3>${b.name} cleared</h3><h5>Exploitation</h5>${this.debriefHTML(b)}<h5>Next</h5><p>${fingers() ? 'Open the map' : padKeys('Open the map (<b>M</b>)')} and activate whichever mission you want next.</p>${foot}`;
    return `<em class="tag">${OP} // ${s.tag}</em><h3>${b.name}</h3>${this.briefHTML(b)}${foot}`;
  }
  briefHTML(b) {
    const now = (t) => { const n = t.done ? '' : t.armed ? 'charge set' : t.note || (t.after && !t.after.done ? `first: ${t.after.label[0].toLowerCase()}${t.after.label.slice(1)}` : ''); return n ? ` <em>${n}</em>` : ''; }; // where it stands
    const s = site(b.name), tasks = lines(b.name, b.tasks).map((l) => `<li class="${l.done ? 'done' : ''}"><b>${l.label}${l.of > 1 ? ` (${l.n} of ${l.of})` : now(l.t)}</b>${l.why}</li>`).join('');
    return `<h5>Situation</h5><p>${s.sit}</p>${s.gain ? `<h5>What it changes</h5><p>${s.gain}</p>` : ''}${this.approachHTML(b)}<h5>Objectives</h5><ul>${tasks}</ul><p class="sign">${HANDLER}: ${s.word}</p>`;
  }
  // what clearing it turned up, and how the count of shells stands
  debriefHTML(b) {
    const has = (q) => q.tasks.find((t) => t.kind === 'ammo'), n = this.bases.filter((q) => has(q) && (q.won || has(q).done)).length * 14, all = this.bases.filter(has).length * 14;
    return (site(b.name).debrief || []).map((t) => `<p>${t}</p>`).join('') + (has(b) ? `<p><b>${n} of ${all} shells destroyed${n < all ? `, ${all - n} left` : ': the count is closed'}.</b></p>` : '');
  }

  // what the drone pictures show of the way in: where the wall is down, and where the gate faces
  approachHTML(b) {
    const p = b.poi, br = p.breach; if (!br) return '';
    const DIR = ['east', 'west', 'south', 'north'], gates = [...this.g.world.gatesOf(p)].map((s) => DIR[s]);
    const what = br.wall === 'fence' ? 'the fence has been cut' : br.wall === 'hesco' ? 'a Hesco bastion has slumped' : br.wall === 'twall' ? 'a T-wall section is down' : 'a stretch of wall has collapsed';
    return `<h5>Approach</h5><p>On the <b>${DIR[br.s]}</b> side ${what}. Boulders give cover most of the way to it from the trees; a patrol walks the outside of the wall. The gate${gates.length > 1 ? 's face' : ' faces'} ${gates.join(' and ')}, across open ground.</p>`;
  }

  dist(b) { const p = this.g.player.pos; return Math.hypot(b.poi.x - p.x, b.poi.z - p.z); }

  // ---------------- HUD ----------------
  hud(cam) {
    const g = this.g, pl = g.player, W = innerWidth, H = innerHeight, show = pl.alive && g.state === 'play';
    const b = this.focus();
    let n = 0;
    const pin = (x, y, z, cls, text, edge) => {
      if (n >= this.pins.length) return;
      const e = this.pins[n++];
      _v.set(x, y, z).project(cam);
      const behind = _v.z > 1;
      if (!edge && (behind || Math.abs(_v.x) > 1 || Math.abs(_v.y) > 1)) { n--; return; }
      const rise = behind ? clamp(Math.atan2(y - cam.position.y, Math.hypot(x - cam.position.x, z - cam.position.z)) / 0.9, -0.7, 0.72) : 0; // (behind him: as high at the edge as it lies above him or below)
      let sx = behind ? -Math.sign(_v.x || 1) * 0.93 : clamp(_v.x, -0.93, 0.93), sy = behind ? rise : clamp(_v.y, -0.7, 0.72);
      style(e, 'display', 'block'); e.className = 'pin ' + cls;
      style(e, 'transform', `translate3d(${((sx * 0.5 + 0.5) * W).toFixed(0)}px,${((-sy * 0.5 + 0.5) * H).toFixed(0)}px,0)`);
      html(e.lastChild, text);
    };
    if (show && b && false) { // the objectives are on the minimap, not hung in the world
      const d = this.dist(b);
      if (d > b.poi.half + 25) pin(b.poi.x, b.poi.h + 9, b.poi.z, 'base', `${b.name}<br>${Math.round(d)}m`, true);
      else for (const t of b.tasks) if (!t.done) {
        const p = t.kind === 'boss' && b.commander ? b.commander.pos : t.pos, td = Math.round(Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z));
        if (t.kind === 'boss') pin(b.boss.x, b.boss.y + 4, b.boss.z, 'task', `HQ ${Math.round(Math.hypot(b.boss.x - pl.pos.x, b.boss.z - pl.pos.z))}m`, false);
        else pin(p.x, p.y + 2.6, p.z, 'task', `${td}m`, false);
      }
    }
    if (show && g.world.berth) g.world.berth.pins(pl).forEach(([p], i) => pin(p.x, p.y + 0.7, p.z, 'task', '', i === 0)); // (a diamond says enough)
    if (show && g.world.lab) g.world.lab.pins(pl).forEach(([p]) => pin(p.x, p.y + 0.7, p.z, 'task', '', true));
    for (; n < this.pins.length; n++) style(this.pins[n], 'display', 'none');
    if (this.tick++ % 10) return;
    style(this.panel, 'display', show && (b || this.open()) ? 'block' : 'none');
    if (this.cardT > 0 && this.cardKey.startsWith('brief')) html(this.cardEl, this.cardHTML(this.cardKey)); // ticks objectives off as they go
    this.cardEl.classList.toggle('show', g.state === 'play' && this.cardT > 0);
    // only a button: what there is to do is on the card it opens. A dot on it: something new to read
    if (show) { html(this.panel, `${fingers() ? '' : padKeys('<b>J</b>')}Objectives`); this.panel.classList.toggle('new', !!this.pending); }
    // no words for how alert they are: the map's markers say it (and the shooting does), as in life
    style(this.alertEl, 'display', 'none');
  }
}
