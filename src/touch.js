// Touch controls for phones and tablets: a floating stick on the left, a look pad over the rest of the
// screen and a small thumb cluster on the right. They drive the same Input the keyboard and mouse do,
// so the game itself never needs to know which one is in use.
// index.html decides whether this is a touch device (it sets html.touch before anything loads, so the
// CSS is right from the first frame); ?touch=1 forces it on a desktop, ?touch=0 turns it off.
import { WEAPONS } from './weapons.js';
import { BOOM } from './airsupport.js';
import { CAMOS } from './operator.js';
import { camoFor } from './camofit.js';
import { file } from './files.js';
import { fingers } from './padkeys.js';
export const TOUCH = document.documentElement.classList.contains('touch');

const SLOT_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Minus', 'Equal'];

// What the keyboard prompts read as on a touch screen.
const NAMES = {
  E: 'USE', 'Hold E': 'HOLD USE', G: 'GRAB', 'Middle mouse': 'KNIFE', MMB: 'MARK', T: 'MARK', N: 'RECALL', Space: 'JUMP',
  'A/D': '◀ ▶', W: '▲', S: '▼', 'W/S': '▲ ▼', 'Space/C': 'JUMP / CROUCH', Shift: 'STICK OUT', LMB: 'FIRE',
};
// A man on the ground or in tow: LET GO, DRAG and EXTRACT are written on the buttons themselves, so nothing is said about them in the middle of the screen.
const plain = (html) => (html.includes('> Hold up') ? html : html.replace(/(^|\s*\u00b7\s*)(<b>Middle mouse<\/b> Extract \u00b7 )?<b>G<\/b> (Drag|Let go of him|Let go of the body)$/, ''));
export const touchKeys = (html) => (fingers() && html ? plain(html).replace('<b>Middle mouse</b> Hold up', '<b>HOLD UP</b>').replace('<b>V</b> Knife', '<b>KNIFE</b>').replace('<b>G</b> Knock out', '<b>KNOCK OUT</b>').replace('<b>E</b> Cut the fence', '<b>CUT</b> the fence').replace(/<b>G<\/b> Drag$/, '<b>DRAG</b> Take him').replace(/<b>([^<]{1,14})<\/b>/g, (m, k) => (NAMES[k] ? `<b>${NAMES[k]}</b>` : m)) : html);

const I = {
  fire: '<svg viewBox="0 0 48 48"><g><path class="br" d="M17.5 18h13v20h-13zM16 40h16v4H16z"/><path class="f" d="M17.5 16C17.5 10 20.5 5 24 2c3.5 3 6.5 8 6.5 14z"/></g></svg>',
  aim: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="4.4"/><circle cx="12" cy="12" r="1.5" class="f"/><path d="M12 1.6v4M12 18.4v4M1.6 12h4M18.4 12h4"/></svg>',
  jump: '<svg viewBox="0 0 24 24"><path d="M5 15l7-7 7 7"/></svg>',
  crouch: '<svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg>',
  reload: '<svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19 4v4h-4"/></svg>',
  unmark: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.3" class="f"/><circle cx="12" cy="12" r="1.3" class="f"/><circle cx="18" cy="12" r="1.3" class="f"/></svg>',
  nods: '<svg viewBox="0 0 24 24"><path d="M9 6h6"/><circle cx="7.5" cy="13" r="4"/><circle cx="16.5" cy="13" r="4"/><circle cx="7.5" cy="13" r="1.2" class="f"/><circle cx="16.5" cy="13" r="1.2" class="f"/></svg>',
  drone: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/><circle cx="6" cy="6" r="2.6"/><circle cx="18" cy="6" r="2.6"/><circle cx="6" cy="18" r="2.6"/><circle cx="18" cy="18" r="2.6"/><rect x="10" y="10" width="4" height="4" class="f"/></svg>',
};
// Buttons: what each one presses, and how. hold = down while the finger is; tap = one press; toggle = on and off.
const BUTTONS = [
  ['fire', 'THROW', 'fire'], ['aim', '', 'aim'], ['jump', '', 'jump'], ['crouch', '', 'crouch'], ['reload', '', 'reload'],
  ['use', 'USE', 'use'], ['knife', 'KNIFE', 'knife'], ['stab', 'KNIFE', 'stab'], ['grab', 'GRAB', 'grab'], ['cut', 'CUT', 'cut'],
  ['recall', 'RECALL', 'recall'], ['mark', 'MARK', 'mark'], ['unmark', '', 'unmark'], ['k9', 'HARASS', 'k9'], ['k9kill', 'KILL', 'k9kill'], ['mag', '2×', 'mag'], ['deto', 'DETONATE', 'deto'], ['air', 'AIR SUPPORT', 'air'], ['raid', 'AMBUSH', 'raid'], ['boom', 'EXPLODE', 'boom'], ['emp', 'EMP', 'emp'], ['rope', 'FAST\nROPE', 'rope'],
];
const ACT = {
  fire: { mouse: true, look: true }, aim: { aim: true }, jump: { hold: 'Space' }, crouch: { hold: 'KeyC', cycle: true },
  reload: { tap: 'KeyR' }, use: { hold: 'KeyE' }, knife: { tap: 'MouseMiddle' }, stab: { tap: 'KeyV' }, grab: { tap: 'KeyG' }, cut: { tap: 'KeyE' },
  recall: { tap: 'KeyN' }, pause: { pause: true }, more: { more: true },
  gdn: { hold: 'BracketLeft' }, gup: { hold: 'BracketRight' }, // the goggles' gain
  nods: { tap: 'KeyL' }, drone: { tap: 'KeyN' }, mag: { tap: 'KeyV' }, mark: { tap: 'KeyT' }, unmark: { tap: 'KeyY' }, k9: { tap: 'K9' }, k9kill: { tap: 'K9KILL' }, deto: { tap: 'KeyK' }, boom: { hold: 'KeyX' }, raid: { hold: 'KeyT', look: true }, rope: { tap: 'KeyF' }, emp: { tap: 'KeyE' }, air: { hold: 'KeyG', look: true },
};
// The drawer: everything used now and then.
const DRAWER = [
  ['KeyB', 'Motorbike'], ['KeyP', '4x4'], ['KeyO', 'Boat'], ['KeyH', 'Helicopter'], ['Digit0', 'Box'], ['KeyZ', 'Fire mode'],
  ['KeyQ', 'Shoulder'], ['camo', 'Camo'],
];

const R = 54; // stick radius, CSS pixels
const THROW_HOLD = 380; // ms a finger has to rest on the screen, still, before a grenade or the spent case is readied
const TAP_SLOP = 10; // how far a finger can wander and still be a tap, CSS pixels

export class TouchControls {
  constructor(game) {
    this.g = game;
    this.ptr = new Map(); // pointer id -> what that finger is doing
    this.aimOn = false; this.shown = false; this.ctx = '';
    const el = (this.el = document.createElement('div'));
    el.id = 'touch'; el.className = 'hidden';
    el.innerHTML = `<div class="t-stick"><i></i></div>
      <div class="t-top">${['more', 'pause'].map((b) => `<button data-b="${b}" aria-label="${b}">${I[b]}</button>`).join('')}</div>
      <div class="t-side">${['nods', 'drone'].map((b) => `<button data-b="${b}" aria-label="${b}">${I[b]}</button>`).join('')}${[['gdn', 'G−', 'gain down'], ['gup', 'G+', 'gain up']].map(([b, t, l]) => `<button data-b="${b}" aria-label="${l}"><span>${t}</span></button>`).join('')}<i class="t-gain"></i></div>
      <div class="t-drawer hidden">${DRAWER.map(([k, l]) => `<button data-k="${k}">${l}</button>`).join('')}</div>
      <div class="t-camos hidden">${CAMOS.map(([k, l], i) => `<button data-camo="${k}"><i style="background-position: 0 ${i * 20}%"></i><span>${l}</span></button>`).join('')}</div>
      ${BUTTONS.map(([b, label, cls]) => `<button class="tb t-${cls}" data-b="${b}" aria-label="${b}">${I[b] || ''}${label ? `<span>${label}</span>` : ''}</button>`).join('')}`;
    document.getElementById('bigmap').after(el);
    this.stick = el.querySelector('.t-stick'); this.knob = this.stick.querySelector('i');
    this.drawer = el.querySelector('.t-drawer'); this.camos = el.querySelector('.t-camos');
    this.btn = {}; for (const b of el.querySelectorAll('[data-b]')) this.btn[b.dataset.b] = b;
    const hint = document.querySelector('#bigmap .hint'); if (hint) hint.innerHTML = '<b>Airdrop: press and hold a spot for 1 second</b><br>Tap a site for its mission · pinch to zoom · tap the map to close';

    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, (e) => this.up(e));
    el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false }); // no zoom, no magnifier, no text callout
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault());
    // leaving the app (a call, the home button) pauses the game
    // back from another app the browser has dropped out of full screen: any tap anywhere takes it back
    // (pointerup and touchend, as those are what a browser counts as a real tap for this)
    for (const t of ['pointerup', 'touchend']) document.addEventListener(t, () => this.fullscreen(), { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.g.state !== 'menu' && this.g.campaign) this.g.campaign.store(); if (document.hidden && this.g.state === 'play' && this.g.input.locked) this.pause(); });
  }

  get input() { return this.g.input; }
  press(code) { const i = this.input; if (code === 'MouseMiddle') { i.pressed.add(code); return; } if (!i.keys.has(code)) i.pressed.add(code); i.keys.add(code); }
  release(code) { this.input.keys.delete(code); }
  tap(code) { this.input.pressed.add(code); }

  down(e) {
    e.preventDefault();
    const x = e.clientX, y = e.clientY, b = e.target.closest('[data-b],[data-k],[data-camo]');
    try { this.el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (b && b.dataset.camo) { this.g.settings.camo = b.dataset.camo; this.g.applySettings(); this.g.audio.click(); this.toggleCamos(true); return; } // (it stays open: he is seen in each of them)
    if (b && b.dataset.k === 'camo') { this.toggleDrawer(false); this.toggleCamos(true); return; }
    if (b && b.dataset.k) { this.tap(b.dataset.k); this.toggleDrawer(false); return; }
    if (!this.drawer.classList.contains('hidden')) this.toggleDrawer(false); // a tap anywhere else closes the drawer
    if (!this.camos.classList.contains('hidden')) { this.toggleCamos(false); if (b && b.dataset.b === 'more') return; }
    if (b) return this.button(e, b.dataset.b);
    const hud = this.g.hud;
    // the briefing card: drag to scroll it, tap to close it
    const card = document.querySelector('.card.show'), cr = card && card.getBoundingClientRect();
    if (cr && cr.width && x >= cr.left && x <= cr.right && y >= cr.top && y <= cr.bottom) {
      this.ptr.set(e.pointerId, { kind: 'card', card, y0: y, st: card.scrollTop, moved: false }); return;
    }
    // the HUD under the finger: hotbar slots, the minimap, the motorbike badge, the objectives button
    const hit = (q, m = 0) => {
      const r = q && q.getBoundingClientRect();
      return r && r.width && x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m && getComputedStyle(q).visibility !== 'hidden';
    };
    // the minimap opens the map (a tap on the open map closes it: TacMap.press)
    if (!hud.mapOpen && !this.g.recon.busy && hit(document.getElementById('minimap'))) { this.tap('KeyM'); return; }
    if (!hud.mapOpen && !this.g.recon.busy) {
      // the INJURED and BROKEN PLATE tags: a finger on one, tapped or held, puts a bandage or a new plate on
      for (const [el, k] of [[hud.el.bleed, 'KeyU'], [hud.el.plate, 'KeyI']]) if (hit(el, 3)) { this.aimOn = false; this.ptr.set(e.pointerId, { kind: 'aid', key: k, t: performance.now() }); this.press(k); return; }
      for (const s of document.querySelectorAll('#hotbar .slot[data-i]')) if (hit(s)) { this.tap(SLOT_KEYS[+s.dataset.i]); return; }
      if (hit(document.getElementById('bikeAb'))) { this.tap('KeyB'); return; }
      if (hit(document.querySelector('.objective'), 10)) { this.tap('KeyJ'); return; }
    }
    // on the open map: one finger drags it, two bring it closer, a tap picks a site or closes it. The missions beside it scroll
    if (hud.mapOpen && hud.map.missions.hit(x, y)) { const m = hud.map.missions.el; this.ptr.set(e.pointerId, { kind: 'card', board: true, card: m, sx: x, sy: y, y0: y, st: m.scrollTop, moved: false }); return; }
    if (hud.mapOpen) { const p = { kind: 'map', lx: x, ly: y, sx: x, sy: y, t: performance.now() }; for (const q of this.ptr.values()) if (q.kind === 'map') q.drag = p.drag = true; this.ptr.set(e.pointerId, p); if (p.drag) hud.map.letGo(); else hud.map.down(x, y); return; }
    // the left of the screen is the stick, the rest is for looking round
    if (x < innerWidth * 0.42 && !hud.mapOpen) {
      this.ptr.set(e.pointerId, { kind: 'stick', ox: x, oy: y });
      this.stick.style.transform = `translate(${x - R}px, ${y - R}px)`; this.stick.classList.add('on');
      this.knob.style.transform = '';
    } else {
      const p = { kind: 'look', lx: x, ly: y, sx: x, sy: y, t: performance.now(), ads: this.aimOn && this.g.player.fp && !hud.mapOpen };
      this.ptr.set(e.pointerId, p);
      // a grenade or the spent case in hand: a finger held still on the screen for a moment draws the arc (after that,
      // dragging turns it) and letting go throws. A finger that starts sliding first is only turning the view
      // (see move), and a brief touch is only a touch, so nothing flies by accident.
      if (this.throwing()) p.timer = setTimeout(() => { if (this.ptr.get(e.pointerId) === p && !p.drag && this.throwing()) { p.throw = true; this.input.mouse.l = true; this.input.mPressed.l = true; } }, THROW_HOLD);
    }
  }

  button(e, name) {
    const a = ACT[name], i = this.input, btn = this.btn[name];
    if (a.pause) { this.pause(); return; }
    if (a.more) { this.toggleDrawer(); return; }
    btn.classList.add('dn');
    const p = { kind: 'btn', name, lx: e.clientX, ly: e.clientY, t: performance.now() };
    this.ptr.set(e.pointerId, p);
    // FIRE with a grenade or the spent case in hand throws it, the same as holding a finger on the screen: held
    // down it draws the arc (and dragging turns it), let go it flies. The hotbar is for going back to a gun.
    if (a.mouse && this.throwing()) { p.throw = true; i.mouse.l = true; i.mPressed.l = true; return; }
    // AIM with a grenade in hand: back to the last gun, and straight on with it
    const swapped = (a.mouse || a.aim) && this.onFoot() && this.g.player.toGun();
    if (swapped && a.mouse) this.g.player.fireCd = 0; // no equip pause: the round goes when the button is pressed
    if (a.mouse) { i.mouse.l = true; i.mPressed.l = true; }
    else if (a.aim) { this.aimOn = swapped || !this.aimOn; if (this.aimOn) i.mPressed.r = true; }
    else if (a.tap) this.tap(a.tap);
    else if (a.cycle && !this.g.player.swimming && !this.g.player.riding && !this.g.player.chute && !this.g.recon.busy) {
      // on foot the down button steps through the stances: standing, crouched, prone, and up again
      const pl = this.g.player;
      this.tap(pl.prone || pl.crouch ? 'KeyX' : 'KeyC');
    }
    else if (a.hold) this.press(a.hold); // flying or swimming, the button is held to go down
  }

  move(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return;
    e.preventDefault();
    const x = e.clientX, y = e.clientY;
    if (p.kind === 'card') { if (Math.abs(y - p.y0) > 8) p.moved = true; if (p.moved) p.card.scrollTop = p.st - (y - p.y0); return; }
    if (p.kind === 'map') {
      const m = this.g.hud.map; if (!this.g.hud.mapOpen) return;
      if (!p.drag && Math.hypot(x - p.sx, y - p.sy) < 14) return; m.letGo();
      const q = [...this.ptr.values()].find((o) => o.kind === 'map' && o !== p); p.drag = true;
      if (!q) m.pan(x - p.lx, y - p.ly);
      else { const d0 = Math.hypot(p.lx - q.lx, p.ly - q.ly), d1 = Math.hypot(x - q.lx, y - q.ly); m.pan((x - p.lx) / 2, (y - p.ly) / 2); if (d0 > 20 && d1 > 20) m.zoom(d1 / d0, (x + q.lx) / 2, (y + q.ly) / 2); }
      p.lx = x; p.ly = y; return;
    }
    if (p.kind === 'stick') {
      let dx = x - p.ox, dy = y - p.oy, d = Math.hypot(dx, dy);
      if (d > R * 2) { const k = (d - R * 2) / d; p.ox += dx * k; p.oy += dy * k; dx = x - p.ox; dy = y - p.oy; d = R * 2; this.stick.style.transform = `translate(${p.ox - R}px, ${p.oy - R}px)`; } // the stick follows a finger that wanders off
      p.vx = dx / R; p.vy = dy / R; p.d = d / R;
      const kd = Math.min(d, R) / (d || 1);
      this.knob.style.transform = `translate(${dx * kd}px, ${dy * kd}px)`;
      this.applyStick(p);
    } else if (p.kind === 'look' || (p.kind === 'btn' && ACT[p.name].look)) {
      // still waiting to become a throw, and the finger is on the move: this is a look round, not a throw
      if (p.timer && !p.throw && !p.drag && Math.hypot(x - p.sx, y - p.sy) >= TAP_SLOP) { clearTimeout(p.timer); p.timer = null; }
      const st = this.g.settings, pl = this.g.player, now = performance.now();
      let k = 2.4 * (st.touchSens ?? 1) / (pl.sens || 1);
      // through a magnified optic: a little quicker overall, and a quick swipe carries the view much further
      // than a slow drag, which stays as fine as before for the last few pixels onto a target
      const v = Math.hypot(x - p.lx, y - p.ly) / Math.max(8, now - (p.lt || now - 16)); // px per ms
      p.v = (p.v || 0) * 0.6 + v * 0.4; p.lt = now;
      const hw = pl.held && pl.held(), pipOn = hw && hw.kind === 'weapon' && WEAPONS[hw.id].pip && pl.adsT > 0.6;
      if (pl.scoped) k *= 1.35 * (1 + Math.min(2.2, Math.max(0, (p.v - 0.2) * 2)));
      else if (pipOn) k *= 1 + Math.min(3.5, Math.max(0, (p.v - 0.25) * 2.5)); // slow drags stay fine for the last pixels; a quick swipe still swings the view
      const mx = (x - p.lx) * k, my = (y - p.ly) * k;
      this.input.dx += mx; this.input.dy += my;
      // in the sights the view follows the finger from the first pixel, for the finest corrections; what it
      // moved is noted until the finger has gone far enough to be a drag, so that a touch that turns out to be
      // a tap that fires (see up) can take it back and the shot goes exactly where the sights were
      if (p.ads && !p.drag) { p.ax = (p.ax || 0) + mx; p.ay = (p.ay || 0) + my; if (Math.hypot(x - p.sx, y - p.sy) >= TAP_SLOP) p.drag = true; }
      p.lx = x; p.ly = y;
    }
  }

  // eight ways round, a dead zone in the middle, and a run when the thumb is pushed out past the ring
  applyStick(p) {
    const d = p.d || 0, nx = d ? p.vx / d : 0, ny = d ? p.vy / d : 0, on = d > 0.25; this.push = d; // (1: at the ring)
    const set = (code, v) => (v ? this.press(code) : this.release(code));
    set('KeyW', on && ny < -0.38); set('KeyS', on && ny > 0.38); set('KeyA', on && nx < -0.38); set('KeyD', on && nx > 0.38);
    // pushed out past the ring it runs, whichever way (at the wheel or the controls: only ahead), but only from standing: crouched or prone it just keeps moving
    const pl = this.g.player, low = !pl.riding && !this.g.recon.busy && (pl.crouch || pl.prone);
    const run = on && d > 1.3 && (!pl.riding || ny < -0.38) && !low;
    set('ShiftLeft', run); this.stick.classList.toggle('run', run);
  }

  up(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return;
    this.ptr.delete(e.pointerId);
    // taken away by the phone, not lifted (a swipe in from the edge, a palm): nothing is fired or thrown for it
    const i = this.input, lost = e.type !== 'pointerup'; if (lost && p.throw) this.g.player.coinAim = false;
    if (p.kind === 'aid') { setTimeout(() => { if (![...this.ptr.values()].some((q) => q.kind === 'aid' && q.key === p.key)) this.release(p.key); }, 60); return; }
    if (p.kind === 'card') { if (!p.moved && !p.board) this.tap('KeyJ'); else if (!p.moved && e.type === 'pointerup' && this.g.hud.mapOpen) this.g.hud.map.press(p.sx, p.sy); return; }
    if (p.kind === 'stick') { p.d = 0; this.applyStick(p); this.stick.classList.remove('on', 'run'); this.knob.style.transform = ''; return; }
    if (p.kind === 'map') { const m = this.g.hud.map; if (!p.drag && e.type === 'pointerup') m.lift(); else m.letGo(); return; }
    if (p.kind === 'look') {
      clearTimeout(p.timer);
      if (p.throw) { setTimeout(() => { if (![...this.ptr.values()].some((q) => q.name === 'fire' || q.throw)) i.mouse.l = false; }, 30); return; }
      // in the sights, a tap anywhere on the look side fires one shot
      if (!lost && p.ads && !p.drag && performance.now() - p.t < 300 && this.aimOn && this.g.player.fp) { i.dx -= p.ax || 0; i.dy -= p.ay || 0; this.tapFire(); }
      return;
    }
    const a = ACT[p.name]; this.btn[p.name].classList.remove('dn');
    clearTimeout(p.timer);
    // a quick tap still has to last one frame, or a full-auto trigger never sees it
    const later = (f) => { const w = 60 - (performance.now() - p.t); if (w > 0) setTimeout(f, w); else f(); };
    if (a.mouse) later(() => { if (![...this.ptr.values()].some((q) => q.name === 'fire' || q.throw)) i.mouse.l = false; });
    else if (a.hold) later(() => this.release(a.hold));
  }

  // a finger turning the view: on the look side of the screen, or on FIRE (which also aims)
  lookHeld() {
    for (const p of this.ptr.values()) if ((p.kind === 'look' && !p.throw) || (p.kind === 'btn' && ACT[p.name].look)) return true;
    return false;
  }

  onFoot() {
    const pl = this.g.player;
    return pl.alive && pl.mode === 'ground' && !pl.riding && !pl.finisher && !this.g.recon.busy && !this.g.hud.mapOpen;
  }

  throwing() {
    const pl = this.g.player, h = pl.held();
    return !!h && (h.kind === 'throw' || h.kind === 'coin') && pl.mode === 'ground' && !pl.riding && !this.g.recon.busy && !this.g.hud.mapOpen;
  }

  tapFire() {
    const i = this.input;
    i.mouse.l = true; i.mPressed.l = true;
    setTimeout(() => { if (![...this.ptr.values()].some((q) => q.name === 'fire')) i.mouse.l = false; }, 60); // held one frame or so: a single round, even on full auto
  }

  toggleCamos(on) {
    const fit = on && camoFor(this.g); if (on) for (const q of this.camos.querySelectorAll('button')) { q.classList.toggle('fits', q.dataset.camo === fit); q.classList.toggle('on', q.dataset.camo === this.g.settings.camo); q.firstChild.style.backgroundImage = `url("${file(import.meta.env.BASE_URL, 'surf/camos.webp')}")`; }
    this.camos.classList.toggle('hidden', !on); this.btn.more.classList.toggle('on', on);
  }
  toggleDrawer(on = this.drawer.classList.contains('hidden')) { this.drawer.classList.toggle('hidden', !on); this.btn.more.classList.toggle('on', on); }

  releaseAll() {
    for (const p of this.ptr.values()) clearTimeout(p.timer);
    this.ptr.clear(); this.aimOn = false;
    const i = this.input; i.keys.clear(); i.mouse.l = i.mouse.r = i.mouse.m = false;
    this.stick.classList.remove('on', 'run'); this.knob.style.transform = '';
    for (const b of Object.values(this.btn)) b.classList.remove('dn');
    this.toggleDrawer(false);
  }

  pause() { this.releaseAll(); this.input.locked = false; this.g.syncPause(); }

  // Full screen and landscape where the browser allows it (it has to come from a tap).
  fullscreen() {
    const d = document.documentElement;
    if (document.fullscreenElement || !d.requestFullscreen) return;
    d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
  }

  // Every frame: show the controls while playing, and only the ones that fit what the player is doing.
  update() {
    const g = this.g, i = this.input, show = fingers() && g.state === 'play' && i.locked && g.player.alive; // (with a controller the glass is clear of them)
    if (show !== this.shown) { this.shown = show; this.el.classList.toggle('hidden', !show); if (!show) this.releaseAll(); }
    if (!show) return;
    const pl = g.player, map = g.hud.mapOpen, drone = g.recon.busy, ride = !!pl.riding;
    const held = pl.held();
    if (map || drone || ride && !pl.aboard || pl.swimming && !pl.wetArms || pl.hostage || pl.drag || pl.finisher || !held || held.kind !== 'weapon') this.aimOn = false; // sights are for guns: a spent case in hand drops them
    i.mouse.r = this.aimOn;
    const raw = g.hud.promptRaw || '';
    const ctx = (map ? 'map ' : drone ? (g.recon.drone.on ? 'drone ' : 'drone away ') : ride ? (pl.ride.heli ? pl.fast.ready ? 'ride heli can-rope ' : 'ride heli ' : pl.aboard ? 'ride boat ' : 'ride ') : 'foot ')
      + (raw.includes('E</b> Cut the fence') ? 'can-cut ' : /<b>(Hold )?E<\/b>/.test(raw) ? 'can-use ' : '') + (/<b>G<\/b>/.test(raw) ? 'can-grab ' : '') + (/<b>V<\/b> Knife/.test(raw) ? 'can-stab ' : '') + (/Knock out/.test(raw) ? 'can-ko ' : /Middle mouse/.test(raw) && /Hold up/.test(raw) ? 'can-seize ' : /Middle mouse<\/b> Extract/.test(raw) ? 'can-seize can-lift ' : '') + (/Middle mouse/.test(raw) ? 'can-knife ' : '')
      + (pl.swimming ? pl.wetArms && pl.pistolAt ? 'swim armed ' : 'swim ' : '') + (pl.chute ? 'aloft ' : '') + (pl.box.on ? 'boxed ' : '') + (g.optic && g.optic !== 'off' ? 'nods-on ' : '') + (this.throwing() ? 'to-throw ' : '') + (this.aimOn ? 'aiming ' : '') + (g.mate && g.mate.on ? 'has-mate ' : '') + (g.mate && g.mate.on && g.mate.amb ? `amb amb-${g.mate.amb.state} ` : '') + (g.recon.inSights ? 'on-target ' : '') + (g.k9 && g.k9.on ? g.k9.busy ? 'dog-out ' : g.k9.state === 'maul' ? '' : (g.k9.can(g.recon.inSights) ? 'has-dog ' : '') + (g.k9.can(g.recon.inSights, true) ? 'dog-kill ' : '') : '') + (g.mate && g.mate.on && g.mate.held ? 'has-mark ' : '') + (pl.prone ? 'prone ' : pl.crouch ? 'low ' : '')
      + (held && held.kind === 'weapon' && WEAPONS[held.id].mag3 ? 'has-mag ' : '') + ((pl.flip ? pl.flip.to : pl.magOn) ? 'mag-on ' : '') + (g.campaign.c4.count ? 'has-c4 ' : '') + (held && held.id === 'c4' ? 'c4 ' : '');
    { const up = ctx.includes('can-lift') ? 'EXTRACT' : ctx.includes('can-seize') ? 'HOLD\nUP' : 'KNIFE'; if (up !== this.upOn) { this.upOn = up; this.btn.knife.querySelector('span').textContent = up; } }
    // the same button drags a man off alive, knocks him out, drags a body or lets go of it: it says which, in every picture (the other buttons can stay the same meanwhile)
    { const t = ctx.includes('can-ko') ? 'KNOCK OUT' : /Let go of/.test(raw) ? 'LET GO' : ctx.includes('can-seize') || /<b>G<\/b> Drag$/.test(raw) ? 'DRAG' : 'GRAB'; if (t !== this.grabOn) { this.grabOn = t; this.btn.grab.querySelector('span').textContent = t; } }
    { const n = g.campaign.c4.count; if (n && n !== this.c4n) this.btn.deto.dataset.n = n; this.c4n = n; }
    if (g.optic && g.optic !== 'off') { // what the gain stands at, and which way it can still go
      const n = g.settings[g.gainKey] || 0; if (n !== this.gainAt) { this.gainAt = n; this.el.querySelector('.t-gain').textContent = `GAIN ${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`; this.btn.gdn.classList.toggle('end', n <= -5); this.btn.gup.classList.toggle('end', n >= 5); }
    }
    if (g.recon.drone.on) { const gn = g.recon.empAt, near = !!gn && gn.poi.power !== false; if (near !== this.empOn) { this.empOn = near; this.btn.emp.classList.toggle('off', !near); } }
    if (g.recon.drone.on) { const a = g.air.button(), b = this.btn.air, sig = a.text + a.off + a.k.toFixed(2); if (sig !== this.airSig) { this.airSig = sig; b.classList.toggle('off', a.off); b.style.setProperty('--k', `${a.k * 100}%`); b.querySelector('span').textContent = a.text; } }
    if (g.recon.drone.on) { const a = g.raid.button(), b = this.btn.raid, sig = a.text + a.off + a.k.toFixed(2); if (sig !== this.raidSig) { this.raidSig = sig; b.classList.toggle('off', a.off); b.style.setProperty('--k', `${a.k * 100}%`); b.querySelector('span').textContent = a.text; } }
    if (g.recon.drone.on) { const k = Math.min(1, (g.recon.boomK || 0) / BOOM), sig = k.toFixed(2); if (sig !== this.boomSig) { this.boomSig = sig; this.btn.boom.style.setProperty('--k', `${k * 100}%`); this.btn.boom.querySelector('span').textContent = k > 0 ? 'HOLD' : 'EXPLODE'; } }
    if (ctx !== this.ctx) {
      this.ctx = ctx; this.el.className = ctx;
      const fs = this.el.querySelector('.t-fire span'); if (fs) fs.textContent = held && held.id === 'c4' ? 'PLANT' : 'THROW';
      const ms = this.el.querySelector('.t-mark span'); if (ms) ms.textContent = ctx.includes('has-mark') || ctx.includes('amb-set') ? 'EXEC' : ctx.includes('amb-go') ? 'MOVING' : 'MARK';
      const ds = this.el.querySelector('.t-k9 span'); if (ds) ds.textContent = ctx.includes('dog-out') ? 'BACK' : 'HARASS';
    }
  }
}
