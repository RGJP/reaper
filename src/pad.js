// Controllers: PlayStation (DualShock 4, DualSense) and Xbox pads, over the browser's Gamepad API. The pad drives the same Input the keyboard and the
// mouse do: a button holds down the key it stands for, the right stick turns the view, and the left one gives Input its stick, so that walking, driving and
// flying go by how far it is pushed. Whatever was touched last is what he plays with, and the whole interface names its buttons (padkeys.js).
// Nothing here needs the mouse to be caught by the page: playing with a pad, Input.free says so.
// The pads are read afresh every picture. What a button does is settled when it goes down and holds until it comes up, whatever happens meanwhile.
import { PAD, glyphs, padName } from './padkeys.js';
import { WEAPONS, itemName } from './weapons.js';
import { setRumble } from './haptics.js';

export const XBOX = typeof navigator !== 'undefined' && /Xbox/.test(navigator.userAgent); // the console itself, in its own Edge
const NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'HOME', 'TOUCH']; // the standard order
const SONY = [1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11, -1, -1, -1, -1, 12, 13]; // the same out of a PlayStation pad the browser does not know: its own order, the cross on an axis of its own
const SLOTS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Minus', 'Equal'];
const GEAR = [['KeyB', 'Motorbike'], ['KeyP', '4x4'], ['KeyH', 'Helicopter'], ['KeyO', 'Boat'], ['KeyZ', 'Fire mode'], ['BracketRight', 'Goggles brighter'], ['BracketLeft', 'Goggles darker'], ['KeyK', 'Detonate C4'], ['KeyY', 'Call off Reaper 2'], ['Digit0', 'Crate']];
const LOOK = { yaw: 3.1, tilt: 0.62, curve: 1.8, more: 0.7, after: 0.35, aim: 0.75 }; // radians a second at the rim; up and down against that; how gentle it is in the middle; how much faster when held right out, and how soon; less of it down the sights
const HOLD = 0.3, OTHER = 1.5; // s: a press becomes a hold; how long the pad in use has to lie still before another takes over (one pad can show up as two)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// A stick, out of its dead zone: round, and from nothing at its edge to everything at the rim.
function stick(x, y, dead) { const m = Math.hypot(x, y) || 0; if (m <= dead) return { x: 0, y: 0, m: 0 }; const k = Math.min(1, (m - dead) / (0.96 - dead)); return { x: x / m * k, y: y / m * k, m: k }; }
const isXbox = (id) => /xbox|xinput|045e/i.test(id), isSony = (id) => !isXbox(id) && /054c|sony|playstation|dualshock|dualsense|wireless controller/i.test(id);

export class Pad {
  constructor(g) {
    this.g = g; this.index = -1; this.t = 0; this.liveAt = -9; this.was = {}; this.now = {}; this.acts = new Map(); this.run = false; this.edge = 0; this.looking = false; this.wheel = null; this.layer = ''; this.layerAt = 0; this.rep = null; this.lost = false; this.selWas = 0; this.selNow = 0; this.pulse = 0;
    this.ls = this.rs = { x: 0, y: 0, m: 0 }; const add = (id) => { const e = document.createElement('div'); e.id = id; e.className = 'hidden'; document.body.appendChild(e); return e; };
    this.bar = add('padbar'); this.ring = add('padwheel');
    setRumble({ on: () => PAD.on, can: () => !!(this.pad && this.pad.vibrationActuator) && !/razer|kishi|backbone|1532/i.test(this.pad.id), // (one that holds the phone has no motor of its own as a rule, and the phone's is felt through it)
      play: (p, kind, pri) => this.rumble(p, kind, pri) });
    // the keyboard or the mouse touched: it is theirs again. (Not for the pointer that some systems move with the stick.)
    const away = () => { this.lost = false; const A = g.audio; if (A && A.ctx && A.ctx.state === 'suspended') A.init(); if (PAD.on && this.t - this.liveAt > 0.3) this.take(false); };
    addEventListener('keydown', (e) => { if (/^Gamepad/.test(e.key || '')) { e.preventDefault(); return; } away(); if (!PAD.on && e.code !== 'Escape' && !e.repeat && g.state === 'play' && g.input.locked && g.input.free) g.lock(); }, true); // (and the mouse turns the view again without a click first)
    addEventListener('mousedown', () => { if (!XBOX) away(); }, true);
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') away(); }, true); // (a palm on the glass while he is at the sticks does nothing: see liveAt)
    addEventListener('pointermove', (e) => { if (!XBOX && e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 4) away(); }, true);
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && g.state === 'play' && g.input.free && g.input.locked) this.pause(); });
    // no mouse to be let go of, so it has to be seen to here: another window in front pauses the game
    addEventListener('blur', () => { this.away = true; if (g.state === 'play' && (g.input.free || g.touch && PAD.on) && g.input.locked) this.pause(); }); addEventListener('focus', () => { this.away = false; }); document.addEventListener('visibilitychange', () => { if (!document.hidden) { this.away = false; this.awake(PAD.on); } });
    if (XBOX) { try { navigator.gamepadInputEmulation = 'gamepad'; } catch (e) { /* not there */ } try { history.pushState(null, ''); addEventListener('popstate', () => history.pushState(null, '')); } catch (e) { /* never mind */ } } // (B is also the console's Back: it must not leave the page)
  }

  // ---- reading it ----
  read(p) {
    const B = p.buttons, v = (i) => { const b = B[i]; return b === undefined ? 0 : typeof b === 'number' ? b : b.value || (b.pressed ? 1 : 0); }, o = { b: {}, lt: 0, rt: 0 }, raw = p.mapping !== 'standard' && isSony(p.id) && p.axes.length >= 6, A = p.axes, dead = clamp(this.g.settings.padDead ?? 0.12, 0.03, 0.4);
    NAMES.forEach((n, i) => { const j = raw ? SONY[i] : i, was = this.now[n]; o.b[n] = j >= 0 && v(j) > (n === 'LT' || n === 'RT' ? was ? 0.15 : 0.3 : 0.5); });
    if (raw) { const h = A[9]; if (h >= -1.01 && h <= 1.01) { const d = Math.round((h + 1) * 3.5); o.b.UP = d === 0 || d === 1 || d === 7; o.b.RIGHT = d >= 1 && d <= 3; o.b.DOWN = d >= 3 && d <= 5; o.b.LEFT = d >= 5 && d <= 7; } }
    o.lt = v(6); o.rt = v(7); o.ls = stick(A[0] || 0, A[1] || 0, dead); o.rs = raw ? stick(A[2] || 0, A[5] || 0, dead) : stick(A[2] || 0, A[3] || 0, dead); return o;
  }
  // Which of the pads that are plugged in: the one in his hands.
  pick() {
    let list = []; try { list = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter((p) => p && p.connected !== false && p.buttons.length > 9); } catch (e) { /* not allowed on this page */ }
    let cur = list.find((p) => p.index === this.index) || null; const busy = (p) => p.buttons.some((b) => (typeof b === 'number' ? b : b.value) > 0.4) || p.axes.slice(0, 2).some((a) => Math.abs(a) > 0.35);
    if (!cur || this.t - this.liveAt > OTHER && !busy(cur)) for (const p of list) if (p !== cur && busy(p)) { if (cur && PAD.on) this.release(); cur = p; this.index = p.index; this.now = {}; break; }
    return cur;
  }
  take(on) {
    if (on === PAD.on) return; PAD.on = on; if (on) this.lost = false; else this.release();
    this.g.onPad(); this.awake(on);
  }
  // a phone dims its screen when nobody touches it: not while he plays with a controller
  awake(on) {
    if (!this.g.touch || !navigator.wakeLock) return; if (!on) { if (this.lit) { this.lit.release().catch(() => {}); this.lit = null; } return; }
    if (this.lit && !this.lit.released || document.hidden) return; navigator.wakeLock.request('screen').then((l) => { if (PAD.on) this.lit = l; else l.release(); }).catch(() => {});
  }
  // symbols: as he chose, or as the pad says it is
  style(p) { const want = this.g.settings.padIcons || 'auto', ps = want === 'auto' ? isSony(p.id) : want === 'ps', sense = /0ce6|0df2|dualsense/i.test(p.id); if (ps !== PAD.ps || sense !== PAD.sense) { PAD.ps = ps; PAD.sense = sense; if (PAD.on) this.g.onPad(); } }

  // ---- every picture ----
  update(dt) {
    const g = this.g, I = g.input; this.t += dt; I.mx = I.my = 0; I.push = 1; this.looking = false;
    const p = this.away ? null : this.pick();
    if (!p) { if (!this.away && this.index >= 0) { this.index = -1; if (PAD.on) { this.take(false); this.lost = true; if (g.state === 'play' && I.locked) this.pause(); } } this.legend(); return; } // (pulled out, or its battery gone: the game waits)
    const o = this.read(p), b = o.b; this.pad = p; this.was = this.now; this.now = b; this.ls = o.ls; this.rs = o.rs; this.lt = o.lt; this.rt = o.rt; this.style(p);
    const any = NAMES.some((n) => b[n]), fresh = NAMES.some((n) => b[n] && !this.was[n]), live = any || o.ls.m > 0.25 || o.rs.m > 0.25; if (live) this.liveAt = this.t;
    let first = false; if (live && !PAD.on) { this.take(true); first = true; } if (!PAD.on) { this.legend(); return; }
    if (fresh) { const A = g.audio; this.lost = false; if (!A.ctx || A.ctx.state === 'suspended') A.init(); } // (sound starts with a press; the browser may want a key or a click for it)
    const layer = this.at(); if (layer !== this.layer) { this.layer = layer; this.layerAt = this.t; this.rep = null; if (layer !== 'play') this.release(); if (this.sel) this.mark(null); first = first || layer !== 'play'; }
    if (layer === 'play') this.play(dt, first); else if (layer && !first) this.ui(dt); this.legend();
  }
  // where he is: playing, or in front of one page or another
  at() {
    const g = this.g, shown = (id) => !document.getElementById(id).classList.contains('hidden');
    if (g.state === 'over') return shown('endscreen') ? 'end' : ''; if (g.state === 'play') return !g.input.locked ? 'pause' : g.player.alive ? 'play' : 'down';
    if (g.opening && g.opening.on) return 'opening'; return g.state === 'menu' && !g.leaving && shown('menu') ? 'menu' : '';
  }

  // ---- playing ----
  tap(code) { this.g.input.pressed.add(code); }
  play(dt) {
    const g = this.g, I = g.input, pl = g.player, L = this.ls, R = this.rs, want = new Set(), b = this.now; this.dt = dt;
    if (pl.sel !== this.selNow) { this.selWas = this.selNow; this.selNow = pl.sel; }
    const held = pl.held(), def = held && held.kind === 'weapon' ? WEAPONS[held.id] : null, drone = g.recon.busy, ride = pl.riding ? pl.ride : null, flying = !!ride && !!ride.heli, aboard = !!pl.aboard, map = g.hud.mapOpen;
    this.aiming = !map && !drone && pl.adsT > 0.4; this.canLoad = !!def && !drone && (!ride || aboard) && held.mag < def.mag && pl.res[def.cal] > 0 && !(pl.reloadT > 0);
    this.ctx = map ? 'map' : g.recon.drone.on ? 'drone' : drone ? 'away' : flying ? 'heli' : ride && !aboard ? 'car' : pl.chute ? 'chute' : aboard ? 'boat' : pl.swimming ? 'swim' : 'foot';
    const aloft = flying && !ride.landed; PAD.hold = aloft || aboard || this.canLoad && !/<b>Hold E<\/b>/.test(g.hud.promptRaw || ''); PAD.heli = flying; PAD.drone = !!g.recon.drone.on; PAD.sig = `${PAD.ps}${PAD.sense}${PAD.hold}${PAD.heli}${PAD.drone}`;
    for (const n of NAMES) {
      if (b[n] && !this.was[n]) { const a = this.bind(n, { map, aloft, aboard, ride, held, pl }); if (a) { a.t = 0; a.ctx = this.ctx; this.acts.set(n, a); if (a.go) a.go(); } }
      const a = this.acts.get(n); if (!a) continue;
      if (b[n]) { a.t += dt; if (a.long && !a.done && a.t >= (a.at || HOLD)) { a.done = true; a.long(a); } if (a.k && (a.ctx === this.ctx || !/map|drone/.test(a.ctx + this.ctx))) want.add(a.k); } // (a button kept down as the drone goes up or the map opens is not yet a press there)
      else { this.acts.delete(n); if (a.up) a.up(a); if (a.short && !a.done) a.short(); }
    }
    if (this.card()) { const d = (b.DOWN ? 1 : 0) - (b.UP ? 1 : 0); if (d) g.campaign.cardEl.scrollTop += d * 420 * dt; }
    if (this.wheel) this.turnWheel(want);
    // the left stick: where he goes
    const ls = L; let mx = ls.x, my = -ls.y, m = ls.m;
    if (this.ctx === 'map') { const s = 900 * (g._ui || 1) * L.m * dt; I.dx += L.x * s; I.dy += L.y * s; this.onMap(dt); mx = my = m = 0; }
    if (this.ctx === 'car') { const gas = (this.rt > 0.04 ? this.rt : 0) - (this.lt > 0.04 ? this.lt : 0); my = gas; if (my > 0.93) want.add('ShiftLeft'); }
    else if ((this.ctx === 'boat' || this.ctx === 'heli') && m > 0.95 && my > 0.38 * m) want.add('ShiftLeft');
    if (this.ctx === 'car') { if (Math.abs(my) > 0.03) want.add(my > 0 ? 'KeyW' : 'KeyS'); if (Math.abs(mx) > 0.25) want.add(mx > 0 ? 'KeyD' : 'KeyA'); }
    else if (m > 0) { const q = 0.38 * m; if (my > q) want.add('KeyW'); if (my < -q) want.add('KeyS'); if (mx > q) want.add('KeyD'); if (mx < -q) want.add('KeyA'); }
    I.mx = mx; I.my = my; I.push = m; this.slack = m < 0.25 ? (this.slack || 0) + dt : 0; if (this.slack > 0.15) this.run = false; if (this.run && /foot|swim|drone/.test(this.ctx)) want.add('ShiftLeft');
    // the right one: where he looks
    const rs = this.wheel ? { x: 0, y: 0, m: 0 } : R; this.looking = rs.m > 0;
    if (rs.m > 0 && this.ctx !== 'map') {
      this.edge = rs.m > 0.95 && !this.aiming ? Math.min(1, this.edge + dt / LOOK.after) : 0; const st = g.settings, c = Math.pow(rs.m, LOOK.curve) / rs.m, turn = LOOK.yaw * (st.padSens ?? 1) * (this.aiming ? LOOK.aim : 1) * dt * c / (0.0022 * (pl.sens || 1)); // (in the mouse's own measure, which is what everything that turns goes by)
      I.dx += rs.x * turn * (1 + LOOK.more * this.edge); I.dy += rs.y * turn * LOOK.tilt * (st.padInvert ? -1 : 1);
    } else this.edge = 0;
    for (const k of want) if (!I.padKeys.has(k) && !I.keys.has(k)) I.pressed.add(k); I.padKeys = want;
  }
  // What a button does, as things stand when it goes down. k: the key it holds; go: at once; short, long: let go of soon, or held
  bind(n, { aloft, aboard, ride, held, pl }) {
    const g = this.g, I = g.input, at = this.ctx, foot = at === 'foot' || at === 'swim' || at === 'boat', tap = (k) => ({ go: () => this.tap(k) }), key = (k) => ({ k });
    if (n === 'MENU') return { go: () => this.pause() };
    if (n === 'TOUCH') return tap('KeyM');
    if (at === 'map') return this.bindMap(n);
    if (n === 'VIEW') return { short: () => this.tap(g.campaign.cardT > 0 ? 'KeyJ' : 'KeyM'), long: () => this.tap('KeyJ') };
    const fire = { go: () => { I.mouse.l = I.mPressed.l = true; }, up: () => { I.mouse.l = false; } };
    const boom = { long: () => this.tap('KeyK'), at: 0.5 };
    if (at === 'drone') return { RT: key('Space'), A: key('Space'), LT: key('KeyC'), B: key('KeyC'), X: tap('KeyE'), Y: key('KeyX'), RB: key('KeyG'), LB: key('KeyT'), UP: tap('KeyN'), RIGHT: tap('KeyL'), L3: { go: () => { this.run = !this.run; } } }[n];
    if (at === 'away') return { UP: tap('KeyN'), RIGHT: tap('KeyL') }[n];
    if (at === 'heli') return { RT: key('Space'), A: key('Space'), LT: key('KeyC'), B: key('KeyC'), X: aloft ? { long: () => this.tap('KeyE'), at: 0.45 } : tap('KeyE'), Y: tap('KeyF'), RB: fire, RIGHT: tap('KeyL'), LEFT: boom }[n];
    if (at === 'car') return { A: key('Space'), X: tap('KeyE'), RIGHT: tap('KeyL'), LEFT: boom, LB: g.mate && (g.mate.held || g.mate.amb) ? tap('KeyT') : null }[n];
    if (at === 'chute') return { A: key('Space'), B: key('KeyC'), RIGHT: tap('KeyL'), LEFT: boom }[n];
    if ((n === 'UP' || n === 'DOWN') && this.card()) return null; // (it scrolls: see play)
    const c4 = g.campaign.c4.count > 0, T = g.tutorial, lesson = T.on && T.shown, aim = this.aiming, m = g.mate, gun = held && held.kind === 'weapon';
    switch (n) {
      case 'RT': return fire;
      case 'LT': return { go: () => { this.run = false; if (!gun && !pl.coinAim && !pl.fragAim && pl.mode === 'ground' && !pl.drag && !pl.hostage) pl.toGun(); I.mouse.r = I.mPressed.r = true; }, up: () => { I.mouse.r = false; } };
      case 'A': return key('Space');
      case 'B': if (at === 'swim') return key('KeyC'); if (at === 'boat') return null; this.run = false;
        if (pl.prone) return tap('KeyC'); if (pl.crouch) return { short: () => this.tap('KeyC'), long: () => this.tap('KeyX') }; return { go: () => this.tap('KeyC'), long: () => { if (!pl.prone) this.tap('KeyX'); }, at: 0.35 };
      case 'X': { const raw = g.hud.promptRaw || '', once = raw.includes('<b>E</b>'), hold = raw.includes('<b>Hold E</b>'), load = this.canLoad;
        if (aim) return tap('KeyR'); if (at === 'boat') return { short: () => this.tap('KeyR'), long: () => this.tap('KeyE') }; if (hold) return { k: 'KeyE', up: (a) => { if (a.t < 0.25 && !once && load) this.tap('KeyR'); } };
        if (!load) return once || ride ? key('KeyE') : tap('KeyR'); return once || ride ? { short: () => this.tap('KeyR'), long: (a) => { a.k = 'KeyE'; } } : tap('KeyR'); }
      case 'Y': return at === 'foot' ? { short: () => this.swap(), long: (a) => { a.k = 'KeyF'; } } : { go: () => this.swap() }; // (held: a frag ready in the hand, thrown as he lets go)
      case 'LB': { const k = aim || m && (m.held || m.amb) ? 'KeyT' : 'KeyQ'; return at === 'boat' ? tap(k) : { short: () => this.tap(k), long: () => this.openWheel('gear', 'LB') }; }
      case 'RB': return { long: () => this.openWheel('guns', 'RB') };
      case 'L3': return aim || /<b>V<\/b> Knife/.test(g.hud.promptRaw || '') ? tap('KeyV') : at === 'boat' ? null : { go: () => { this.run = !this.run; } };
      case 'R3': return tap('MouseMiddle');
      case 'UP': return tap('KeyN');
      case 'DOWN': if (aim) return tap('KeyG'); if (lesson && !pl.canDress() && !pl.canPlate()) return { short: () => T.next(), long: () => T.finish(), at: 1 };
        return key(pl.hurt && (pl.dressings > 0 || !(pl.cracked && pl.plates > 0)) ? 'KeyU' : 'KeyI');
      case 'LEFT': return aim ? key('KeyQ') : c4 ? { short: () => this.tap('KeyG'), long: () => this.tap('KeyK'), at: 0.5 } : tap('KeyG');
      case 'RIGHT': return aim ? { short: () => this.tap('KeyL'), long: (a) => { a.k = 'KeyE'; }, at: 0.18 } : tap('KeyL'); // (the goggles, always; held down the sights he leans)
      default: return null;
    }
  }
  // the briefing is open, and longer than there is room for
  card() { const c = this.g.campaign; return c.cardT > 0 && c.cardEl.scrollHeight > c.cardEl.clientHeight + 4; }
  // the last gun he had, and out of anything that is no gun straight back to one
  swap() {
    const pl = this.g.player, gun = (i) => !!pl.inv[i - 1] && pl.inv[i - 1].kind === 'weapon', n = pl.inv.length; let i = 0;
    if (!gun(pl.sel)) i = gun(pl.lastGun) ? pl.lastGun : pl.inv.findIndex((q) => q && q.kind === 'weapon') + 1; else if (this.selWas !== pl.sel && gun(this.selWas)) i = this.selWas; else for (let k = 1; k < n && !i; k++) { const j = (pl.sel - 1 + k) % n + 1; if (gun(j)) i = j; }
    if (i > 0) this.tap(SLOTS[i - 1]);
  }

  // ---- the wheels: held open, pointed at with the right stick, and let go (he can walk on meanwhile) ----
  openWheel(kind, btn) { // (old: a stick already pushed as it opened, to walk or to look, is not yet a choice)
    const g = this.g, pl = g.player, c4 = g.campaign.c4.count, m = g.mate, nods = (g.optic || 'off') !== 'off', icon = (i) => { const q = document.querySelector(`#hotbar .slot[data-i="${i}"] .ic`); return q ? q.innerHTML : ''; };
    const list = kind === 'guns' ? pl.inv.map((it, i) => it && { code: SLOTS[i], name: itemName(it), n: it.kind === 'weapon' ? '' : document.querySelector(`#hotbar .slot[data-i="${i}"] .cnt`)?.textContent || '', ic: icon(i), on: pl.sel === i + 1 }).filter(Boolean)
      : GEAR.map(([code, name]) => ({ code, name, n: code === 'KeyK' && c4 ? String(c4) : '', ic: '', off: code === 'KeyK' ? !c4 : code === 'KeyY' ? !(m && (m.held || m.amb)) : /^Br/.test(code) ? !nods : false, live: /^Br/.test(code) }));
    const was = this.rs; this.wheel = { list, btn, at: -1, old: was.m > 0.3 ? Math.atan2(was.x, -was.y) : null }; document.documentElement.classList.add('wheeling'); const n = list.length;
    this.ring.className = kind; this.ring.innerHTML = `<div class="pw-in"><p></p><small>${glyphs('{RS}')}</small></div>` + list.map((q, i) => { const a = i / n * Math.PI * 2; return `<div class="pw${q.off ? ' off' : ''}${q.on ? ' cur' : ''}" style="left:${(50 + Math.sin(a) * 39).toFixed(2)}%;top:${(50 - Math.cos(a) * 39).toFixed(2)}%">${q.ic ? `<div class="ic">${q.ic}</div>` : `<span>${q.name}</span>`}${q.n ? `<em>${q.n}</em>` : ''}</div>`; }).join('');
  }
  turnWheel(want) {
    const w = this.wheel, s = this.rs, n = w.list.length;
    if (w.old !== null) { const d = Math.atan2(s.x, -s.y) - w.old; if (s.m < 0.3 || Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > 0.6) w.old = null; }
    if (s.m > 0.45 && w.old === null) { let a = Math.atan2(s.x, -s.y); if (a < 0) a += Math.PI * 2; const i = Math.round(a / (Math.PI * 2) * n) % n; if (i !== w.at) { w.at = i; this.g.audio.click(); [...this.ring.querySelectorAll('.pw')].forEach((e, k) => e.classList.toggle('sel', k === i)); this.ring.querySelector('p').textContent = w.list[i].name; } }
    const q = w.list[w.at]; if (q && q.live && !q.off && s.m > 0.45 && w.old === null) want.add(q.code); // (brighter, darker: as long as it is pointed at)
    if (this.now[w.btn]) return; this.shutWheel(); if (q && !q.off && !q.live) this.tap(q.code);
  }
  shutWheel() { this.wheel = null; this.ring.className = 'hidden'; document.documentElement.classList.remove('wheeling'); }

  // ---- the open map ----
  bindMap(n) {
    const g = this.g, M = g.hud.map, L = M.missions;
    return { A: { go: () => M.down(M.cx, M.cy), up: () => { if (g.hud.mapOpen) M.lift(); } }, B: { go: () => { if (M.spot) M.unask(); else if (L.shown && L.sel) L.select(null); else if (L.shown) L.show(false); else this.tap('KeyM'); } }, VIEW: { go: () => this.tap('KeyM') }, Y: { go: () => { g.audio.click(); L.show(!L.shown); L.select(null); if (L.shown) { const r = L.el.getBoundingClientRect(); M.cx = r.left + r.width * 0.5; M.cy = r.top + Math.min(40, r.height / 2); } } } }[n];
  }
  onMap(dt) {
    const M = this.g.hud.map, R = this.rs, z = this.rt - this.lt; if (Math.abs(z) > 0.05) M.zoom(Math.pow(3.2, z * dt), M.cx, M.cy);
    if (R.m > 0) { if (M.missions.shown && M.missions.hit(M.cx, M.cy)) M.missions.el.scrollTop += R.y * 1100 * dt; else M.pan(-R.x * R.m * 900 * dt, -R.y * R.m * 900 * dt); }
    const d = (this.now.DOWN ? 1 : 0) - (this.now.UP ? 1 : 0); if (d && M.missions.shown) M.missions.el.scrollTop += d * 700 * dt;
  }

  // ---- stopping ----
  release() { // every key and button he had down comes up
    const I = this.g.input; for (const a of this.acts.values()) if (a.up && a.ctx !== 'map') { a.k = null; a.t = 9; a.up(a); } this.acts.clear(); const pl = this.g.player; if (pl) pl.fragAim = pl.coinAim = false; I.padKeys = new Set(); I.mx = I.my = 0; this.run = false; if (this.wheel) this.shutWheel(); this.g.hud && this.g.hud.map && this.g.hud.map.letGo();
    this.pulse++; try { const v = this.pad && this.pad.vibrationActuator; if (v && v.reset) { const r = v.reset(); if (r && r.catch) r.catch(() => {}); } } catch (e) { /* never mind */ }
  }
  pause() { const g = this.g, I = g.input; this.release(); I.free = false; if (document.pointerLockElement) document.exitPointerLock(); I.locked = false; g.syncPause(); }

  // ---- menus ----
  hit(n) { return this.now[n] && !this.was[n]; }
  root() { const q = (s) => document.querySelector(s); return this.layer === 'end' ? q('#endscreen') : this.layer === 'pause' ? q('#pause') : q('#menu .panel.open') || q('#menu nav'); }
  list(root) { return [...root.querySelectorAll('button, input, select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.disabled; }); }
  mark(e) { if (this.sel) this.sel.classList.remove('padon'); this.sel = e && e.matches('input, select') ? e.closest('label') || e : e; this.el = e; if (e) { this.sel.classList.add('padon'); e.focus({ preventScroll: true }); this.sel.scrollIntoView({ block: 'nearest' }); } }
  // the cross or the left stick, one step at a press, and on by itself when held
  dir(dt) {
    const b = this.now, L = this.ls, a = Math.abs(L.x) > Math.abs(L.y), d = b.UP ? 'up' : b.DOWN ? 'down' : b.LEFT ? 'left' : b.RIGHT ? 'right' : L.m > 0.55 ? (a ? L.x > 0 ? 'right' : 'left' : L.y > 0 ? 'down' : 'up') : '';
    if (!d) { this.rep = null; return ''; } if (!this.rep || this.rep.d !== d) { this.rep = { d, t: 0.38 }; return d; } if ((this.rep.t -= dt) > 0) return ''; this.rep.t = 0.085; return d;
  }
  ui(dt) {
    const g = this.g; if (this.layer === 'down') return;
    if (this.layer === 'opening') { const o = g.opening; if (this.hit('A')) { if (!o.go.classList.contains('hidden')) o.finish(); else o.next(); } else if (this.hit('B') || this.hit('MENU')) o.finish(); return; }
    if (this.t - this.layerAt < (this.layer === 'end' ? 0.8 : 0.15)) return; // (a page that has only just come up is not for the button he was pressing)
    const root = this.root(), pause = this.layer === 'pause', all = this.list(root); if (!all.length) return; const A = g.audio, main = pause ? root.querySelector('.pz-main') : root.querySelector('.scroll') || root, tabs = pause ? [...root.querySelectorAll('.pz-tab')] : [];
    if (this.root0 !== root || !this.el || !this.el.isConnected || !all.includes(this.el)) { this.root0 = root; const was = this.back && all.includes(this.back) ? this.back : null; this.mark(was || (pause ? root.querySelector('#resumeBtn') : root.id === 'panel-sure' ? root.querySelector('[data-close]') : root.matches('.panel') ? all.find((e) => !e.matches('[data-close]')) || all[0] : root.querySelector('.on') || all[0])); this.back = null; }
    if (pause && this.hit('MENU')) { g.lock(); return; }
    const inside = pause && main.contains(this.el), d = this.dir(dt), e = this.el, group = inside ? all.filter((q) => main.contains(q)) : pause ? all.filter((q) => !main.contains(q)) : all, i = group.indexOf(e);
    if (pause && (this.hit('LB') || this.hit('RB'))) { const k = tabs.findIndex((q) => q.classList.contains('on')), t = tabs[(k + (this.hit('RB') ? 1 : tabs.length - 1)) % tabs.length]; A.click(); t.click(); this.mark(t); return; }
    if (this.hit('B')) { A.click(); if (inside) this.mark(tabs.find((q) => q.classList.contains('on')) || null); else if (pause) g.lock(); else { const c = root.querySelector('[data-close]'); if (c) { const id = root.id.replace('panel-', ''); this.back = document.querySelector(`#menu nav [data-panel="${id}"]`); c.click(); } } return; }
    if (this.hit('A')) {
      A.click(); if (e.type === 'checkbox') e.click(); else if (e.tagName === 'SELECT') this.turn(e, 1); else if (e.type !== 'range') { e.click(); if (pause && e.matches('.pz-tab')) this.enter(main); } return;
    }
    if (d === 'left' || d === 'right') {
      if (e.type === 'range' || e.tagName === 'SELECT') this.turn(e, d === 'right' ? 1 : -1); else if (e.type === 'checkbox') { if (e.checked !== (d === 'right')) e.click(); }
      else if (e.closest('.man-nav')) { const q = group[clamp(i + (d === 'right' ? 1 : -1), 0, group.length - 1)]; if (q !== e) { this.mark(q); q.click(); } } else if (pause && !inside && d === 'right' && e.matches('.pz-tab')) { e.click(); this.enter(main); } else if (inside && d === 'left') this.mark(tabs.find((q) => q.classList.contains('on')));
    } else if (d) {
      const down = d === 'down' ? 1 : -1, book = e.closest('.man-nav'), q = book ? null : group[i + down];
      if (q) { this.mark(q); if (q.matches('.pz-tab') && !q.classList.contains('on')) q.click(); } else if (inside || !pause) main.scrollTop += down * 90; // (nothing more to pick: the page itself goes on)
    }
    if (this.rs.m > 0) main.scrollTop += this.rs.y * 1300 * dt;
  }
  enter(main) { const q = this.list(main)[0]; if (q) this.mark(q); }
  turn(e, by) {
    if (e.tagName === 'SELECT') { const n = e.options.length; e.selectedIndex = (e.selectedIndex + by + n) % n; e.dispatchEvent(new Event('change', { bubbles: true })); return; }
    const a = +e.min, b = +e.max, s = +e.step || 1, by1 = Math.max(s, Math.round((b - a) / 30 / s) * s); e.value = String(clamp(+e.value + by * by1, a, b)); e.dispatchEvent(new Event('input', { bubbles: true }));
  }
  // the line at the foot of a page: what the buttons do there
  legend() {
    if (this.lost && this.g.state === 'play' && this.g.input.locked) this.lost = false; // (he went on without it)
    const g = this.g, l = this.lost ? '' : PAD.on ? this.layer : ''; let t = '';
    if (this.lost) t = g.state === 'play' || g.state === 'menu' ? g.touch ? 'Controller disconnected. Put it back and press a button, or go on with the screen' : 'Controller disconnected. Plug it back in and press a button, or go on with the keyboard and mouse' : '';
    else if (PAD.on) t = l === 'menu' ? (this.root().matches('.panel') ? '{A} Select   {LEFT} {RIGHT} Change   {B} Back' : '{A} Select') : l === 'pause' ? '{A} Select   {LEFT} {RIGHT} Change   {LB} {RB} Page   {RS} Scroll   {B} Back' : l === 'end' ? '{A} Select' : l === 'opening' ? '{A} Next   {B} Skip' : '';
    else if (XBOX && g.state === 'menu') t = 'Press any button to use the controller. If it moves a pointer instead, hold the Menu button';
    const sig = t + PAD.ps + PAD.sense; if (sig === this.said) return; this.said = sig; this.bar.innerHTML = t.split('   ').map((q) => `<span>${glyphs(q)}</span>`).join(''); this.bar.classList.toggle('hidden', !t);
  }

  // ---- what he feels ---- p: milliseconds, or on, off, on ...
  rumble(p, kind, pri) {
    const v = this.pad && this.pad.vibrationActuator; if (!v || !v.playEffect) return 0; const n = ++this.pulse, [strong, weak] = kind === 'shot' ? [0.35, 0.5] : kind === 'tap' ? [0, 0.35] : pri >= 3 ? [1, 1] : pri === 2 ? [0.8, 0.6] : [0.3, 0.45]; let at = 0;
    const trig = kind === 'shot' && v.effects && v.effects.includes && v.effects.includes('trigger-rumble'); // (an Xbox pad kicks in the trigger itself)
    (Array.isArray(p) ? p : [p]).forEach((ms, i) => { if (i % 2 === 0) { const len = Math.max(45, ms), go = () => { if (n !== this.pulse || !PAD.on) return; try { const r = v.playEffect(trig ? 'trigger-rumble' : 'dual-rumble', { startDelay: 0, duration: len, strongMagnitude: strong, weakMagnitude: weak, ...(trig ? { leftTrigger: 0, rightTrigger: 0.6 } : {}) }); if (r && r.catch) r.catch(() => {}); } catch (e) { /* this pad cannot */ } }; if (at) setTimeout(go, at); else go(); } at += ms; });
    return at;
  }
}
export { padName };
