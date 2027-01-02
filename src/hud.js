// DOM heads-up display: vitals, hotbar, minimap, prompts, damage numbers.
import * as THREE from 'three';
import { RARITY, WEAPONS, HEALS, CALIBRES, itemRarity, itemName } from './weapons.js';
import { TacMap } from './tacmap.js';
import { touchKeys } from './touch.js'; import { PAD, padKeys, padText, fingers } from './padkeys.js';

export const ICONS = {
  // two blocks under a band, the firing box with its lamp, a wire
  c4: '<svg viewBox="0 0 64 64"><path d="M6 24h52v11H6zM6 38h52v11H6z" fill="currentColor"/><path d="M20 15h24v26H20z" fill="currentColor" stroke="#1a1f1c" stroke-width="3"/><path d="M25 20h14v7H25z" fill="#1a1f1c"/><circle cx="32" cy="34" r="3" fill="#ff4a34"/><path d="M44 19c8-4 12 1 9 7" fill="none" stroke="currentColor" stroke-width="3"/></svg>',
  frag: '<svg viewBox="16 -1 64 42"><path d="M48 1 L51.1 10.8 L58.6 5.3 L55.5 14 L69.1 10.2 L59.8 17.5 L68 20 L57.7 22.1 L68 29.2 L56.2 26.5 L59.9 36.5 L51.1 29.2 L48 36.5 L45.3 28 L35.8 36.9 L39.4 26.9 L29.6 28.5 L37.7 22.2 L25.5 20 L37.1 17.7 L26.9 10.2 L39.4 13.1 L37.7 5.7 L45.3 12Z" fill="currentColor"/><path d="M48 13 L50.1 16.8 L54.8 15.3 L53 19.3 L57.6 21 L53 22.7 L54.8 26.7 L50.1 25.2 L48 29 L45.9 25.2 L41.2 26.7 L43 22.7 L38.4 21 L43 19.3 L41.2 15.3 L45.9 16.8Z" fill="#000" fill-opacity=".38" stroke-opacity=".38"/></svg>',
  smoke: '<svg viewBox="16 -1 64 42"><g fill="currentColor"><circle cx="34" cy="25" r="8"/><circle cx="44" cy="17" r="10"/><circle cx="56" cy="15" r="9"/><circle cx="65" cy="22" r="8"/><circle cx="58" cy="28" r="8"/><circle cx="46" cy="28" r="9"/><circle cx="26" cy="30" r="5"/><circle cx="72" cy="29" r="5"/><rect x="26" y="28" width="46" height="7" rx="3.5"/></g></svg>',
  flash: '<svg viewBox="16 -1 64 42"><path d="M49.6 20 L49.8 20.3 L49.9 20.7 L49.9 21.2 L49.8 21.6 L49.5 22.1 L49.1 22.5 L48.5 22.8 L47.8 23 L47.1 23.1 L46.2 23.1 L45.4 22.9 L44.6 22.5 L43.9 22 L43.3 21.3 L42.9 20.4 L42.6 19.5 L42.6 18.5 L42.9 17.5 L43.4 16.6 L44.1 15.7 L45.1 14.9 L46.3 14.3 L47.7 13.9 L49.1 13.8 L50.6 13.9 L52.1 14.3 L53.5 15 L54.8 16 L55.8 17.2 L56.5 18.5 L56.9 20.1 L56.9 21.6 L56.6 23.2 L55.9 24.8 L54.7 26.2 L53.3 27.4 L51.5 28.4 L49.5 29 L47.4 29.3 L45.1 29.2 L43 28.7 L40.9 27.8 L39 26.5 L37.5 24.9 L36.3 23.1 L35.6 21 L35.4 18.8 L35.7 16.6 L36.6 14.4 L38 12.4 L39.8 10.6 L42 9.2 L44.6 8.2 L47.4 7.7 L50.4 7.6 L53.3 8.1 L56.1 9.1 L58.6 10.6 L60.8 12.5 L62.5 14.8 L63.7 17.4 L64.2 20.2 L64 23 L63.2 25.8 L61.7 28.5 L59.6 30.9 L57 32.8 L53.9 34.3 L50.4 35.2 L46.8 35.6 L43.2 35.2 L39.6 34.3 L36.3 32.7 L33.4 30.5 L31 27.8 L29.3 24.8 L28.4 21.4 L28.2 18 L28.9 14.5 L30.3 11.2 L32.6 8.2 L35.5 5.6 L39 3.5 L43 2.1 L47.3 1.4 L51.7 1.4 L56 2.3 L60.1 3.9 L63.8 6.2 L66.9 9.1 L69.3 12.5 L70.8 16.3 L71.4 20.4 L71.1 24.5 L69.8 28.5 L67.5 32.3" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><g fill="currentColor"><path d="M22 2 L23.6 5.8 L27.7 6.1 L24.6 8.8 L25.5 12.9 L22 10.7 L18.5 12.9 L19.4 8.8 L16.3 6.1 L20.4 5.8Z"/><path d="M74 1.5 L75.5 5 L79.2 5.3 L76.4 7.8 L77.2 11.4 L74 9.5 L70.8 11.4 L71.6 7.8 L68.8 5.3 L72.5 5Z"/><path d="M75 28.5 L76.2 31.4 L79.3 31.6 L76.9 33.6 L77.6 36.6 L75 35 L72.4 36.6 L73.1 33.6 L70.7 31.6 L73.8 31.4Z"/><path d="M21 29 L22.1 31.5 L24.8 31.8 L22.7 33.6 L23.4 36.2 L21 34.8 L18.6 36.2 L19.3 33.6 L17.2 31.8 L19.9 31.5Z"/></g></svg>',
  ar: '<svg viewBox="0 0 96 40"><path d="M2 14h50l3-4h14v5h20v6H70l-4 3H52l-3 14h-8l1-12H30l-6 9h-9l5-10H8v-4H2z" fill="currentColor"/></svg>',
  smg: '<svg viewBox="0 0 96 40"><path d="M14 13h40l3-3h9v4h26v6H68l-4 4H52l-2 12h-8l1-12H32l-5 9h-9l4-9h-8z" fill="currentColor"/></svg>',
  sniper: '<svg viewBox="0 0 96 40"><path d="M2 16h6v12H2zM8 17h14v3H8zM22 15h50v7H22zM30 22h6l-3 10h-6zM42 22h10v11H42z" fill="currentColor"/><rect x="72" y="16" width="22" height="3" rx="1" fill="currentColor"/><rect x="34" y="8" width="22" height="6" rx="2" fill="currentColor"/><rect x="40" y="14" width="4" height="4" fill="currentColor"/></svg>',
  pistol: '<svg viewBox="0 0 96 40"><path d="M4 12h34v7H4zM38 9h40v10H38zM62 19h17l7 18H70z" fill="currentColor"/><path d="M48 19v8h14" fill="none" stroke="currentColor" stroke-width="3"/></svg>',
  // a launcher: the flared ends, the tube, the grip, the sights
  at4: '<svg viewBox="0 0 96 40"><path d="M3 8h6l5 5h66l5-5h7v22h-7l-5-5H14l-5 5H3z" fill="currentColor"/><path d="M20 25h7v11h-6zM26 6h3v7h-3zM40 7h3v6h-3zM52 10h22v3H52z" fill="currentColor"/><path d="M34 13h4v12h-4z" fill="#123" fill-opacity=".45"/></svg>',
  // a spent case standing on its rim: neck, shoulder, body, groove
  coin: '<svg viewBox="0 0 64 64"><g transform="rotate(38 32 32)"><path d="M26.5 4h11v12l3.5 7v26H23V23l3.500-7z" fill="currentColor"/><path d="M24.500 51.500h15v2.500h-15zM22 56h20v5H22z" fill="currentColor"/><path d="M27.500 25v21" stroke="#123" stroke-width="2.500" fill-opacity=".35" stroke-opacity=".35" stroke-linecap="round"/><ellipse cx="32" cy="4.500" rx="5.500" ry="1.800" fill="#123" fill-opacity=".6" stroke-opacity=".6"/></g></svg>',
  // a bandage strip with its pad, and a red medical cross on it
  bandage: '<svg viewBox="0 0 64 64"><g transform="rotate(-45 32 32)"><rect x="3" y="19" width="58" height="26" rx="13" fill="currentColor"/><rect x="19.5" y="21.5" width="25" height="21" rx="3" fill="#123" fill-opacity=".22" stroke-opacity=".22"/><g fill="#123" opacity=".55"><circle cx="10" cy="28" r="1.8"/><circle cx="10" cy="36" r="1.8"/><circle cx="15" cy="32" r="1.8"/><circle cx="54" cy="28" r="1.8"/><circle cx="54" cy="36" r="1.8"/><circle cx="49" cy="32" r="1.8"/></g></g><path d="M28.5 21h7v7.5h7.5v7h-7.5v7.5h-7v-7.5h-7.5v-7h7.5z" fill="#e0281e" stroke="#123" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  shield_s: '<svg viewBox="0 0 64 64"><path d="M18 8h28l6 8v40H12V16z" fill="currentColor"/><path d="M22 20h20" stroke="#123" stroke-width="4"/></svg>',
  wood: '<svg viewBox="0 0 64 64"><rect x="6" y="14" width="52" height="10" rx="2" fill="currentColor"/><rect x="10" y="28" width="48" height="10" rx="2" fill="currentColor"/><rect x="6" y="42" width="52" height="10" rx="2" fill="currentColor"/></svg>',
  wall: '<svg viewBox="0 0 64 64"><rect x="10" y="8" width="44" height="48" fill="none" stroke="currentColor" stroke-width="6"/></svg>',
  floor: '<svg viewBox="0 0 64 64"><path d="M4 40 L32 26 L60 40 L32 54Z" fill="none" stroke="currentColor" stroke-width="6"/></svg>',
  ramp: '<svg viewBox="0 0 64 64"><path d="M6 56 L58 10 L58 56Z" fill="none" stroke="currentColor" stroke-width="6"/></svg>',
};

const $ = (id) => document.getElementById(id);
// only touch the DOM when a value actually changed (avoids per-frame layout work / stutter)
const setHTML = (el, v) => { if (el._v !== v) { el._v = v; el.innerHTML = v; } };
const setText = (el, v) => { v = String(v); if (el._v !== v) { el._v = v; el.textContent = v; } };
const setStyle = (el, k, v) => { const key = '_s' + k; if (el[key] !== v) { el[key] = v; el.style[k] = v; } };

export class HUD {
  constructor(game) {
    this.g = game;
    { const h = $('hud'), l = $('lens'), same = () => { l.className = h.className; }; same(); new MutationObserver(same).observe(h, { attributes: true, attributeFilter: ['class'] }); } // (index.html)
    this.el = {
      hud: $('hud'), cross: $('crosshair'), hit: $('hitmarker'), scope: $('scope'),
      mini: $('minimap'), loc: $('loc'), banner: $('banner'),
      prompt: $('prompt'), progress: $('progress'), shieldBar: document.querySelector('#vitals .shield i'), shieldTxt: document.querySelector('#vitals .shield span'),
      healthBar: document.querySelector('#vitals .health i'), healthTxt: document.querySelector('#vitals .health span'),
      ammo: $('ammo'), hotbar: $('hotbar'), bikeAb: $('bikeAb'),
      bigmap: $('bigmap'), toasts: $('toasts'), center: $('centerMsg'),
      shieldTrail: document.querySelector('#vitals .shield b'), healthTrail: document.querySelector('#vitals .health b'),
      healthWrap: document.querySelector('#vitals .health'),
    };
    // start the bars at their real values so nothing animates in when the HUD first appears
    for (const [el, w] of [[this.el.shieldBar, '0%'], [this.el.shieldTrail, '0%'], [this.el.healthBar, '100%'], [this.el.healthTrail, '100%']]) setStyle(el, 'width', w);
    this.map = new TacMap(game, this.el.mini, this.el.bigmap.querySelector('canvas'));
    this.hitT = 0;
    this.hotbarSig = '';
    this._v = new THREE.Vector3();
    this.mapOpen = false;
  }

  toggleMap() {
    this.mapOpen = !this.mapOpen;
    this.el.bigmap.classList.toggle('hidden', !this.mapOpen); this.el.hud.classList.toggle('mapopen', this.mapOpen);
    if (this.mapOpen) { this.g.campaign.cardT = 0; this.map.open(); }
  }

  // no hit markers: whether a round told is for the eye to judge, from how the enemy reacts
  hitmarker() {}

  // the whole screen to black (0 to 1), held there by whoever calls it each frame; unblack fades it off
  blackout(v) { this.blackV = v; this.blackRate = 0; }
  unblack(sec) { this.blackRate = 1 / sec; }

  // Messages: one at a time, in one place high on the screen, and always the newest: it takes the place of whatever
  // is showing at once, so nothing is ever read after it has stopped being true. Only the first moment of a message is
  // kept from lesser ones (rank: 0 chatter, 1 a note, 2 a banner, 3 a warning): chatter is dropped then, and of the
  // rest the latest waits out that moment.
  banner(text, color = '#fff') { this._say('banner', [text, color], 3.0, 2); }
  center(text, sub = '') { this._say('center', [text, sub], sub ? 3.2 : 2.6, 2); }
  toast(text, secs = 1.8) { this._say('toast', [text], Math.max(2.3, secs), 1); }
  warn(text, secs = 1.6) { this._say('toast', [text], secs, 3); }
  // somebody speaking: a green dot before a friend's name, a red one before an enemy, who is never named (nobody
  // knows which of them it was)
  friend(name, line, secs = 2.3, rank = 1) { this._say('toast', [`${name}: \u201c${line}\u201d`, 'friend'], secs, rank); }
  enemy(line, secs = 2.3, rank = 0) { this._say('toast', [`Enemy: \u201c${line}\u201d`, 'enemy'], secs, rank); }
  drop(start) { const m = this.msgNow; if (m && m.args[0].startsWith(start)) { clearTimeout(this.msgEnd); this.el.toasts.replaceChildren(); this.msgNow = null; } } // a hint already followed goes at once
  _say(kind, args, dur, rank) {
    args = args.map(padText); const key = kind + '|' + args.join('|'), now = this.msgNow, m = { kind, args, dur, key, rank };
    if (now && now.key === key) return;
    const left = now ? now.at + 1200 - performance.now() : 0;
    if (now && rank < now.rank && left > 0) {
      if (rank && !(this.msgNext && this.msgNext.rank > rank)) { this.msgNext = m; clearTimeout(this.msgWait); this.msgWait = setTimeout(() => this._show(this.msgNext), left); }
      return;
    }
    this._show(m);
  }
  _show(m) {
    clearTimeout(this.msgWait); clearTimeout(this.msgEnd); this.msgNext = null;
    this.msgNow = m; m.at = performance.now(); const d = m.dur;
    // one look for every message (alarm, site cleared, objective done, hints): the toast panel. A banner may carry
    // an accent colour, shown as a stripe down its left edge; a centre message has a second, smaller line.
    const t = document.createElement('div'); t.className = 'toast';
    if (m.kind === 'center') {
      const a = document.createElement('div'); a.className = 'tt'; a.textContent = m.args[0]; t.append(a);
      if (m.args[1]) { const s = document.createElement('div'); s.className = 'ts'; s.textContent = m.args[1]; t.append(s); }
    } else t.textContent = m.args[0];
    if (m.kind === 'toast' && m.args[1]) { const i = document.createElement('i'); i.className = 'who ' + m.args[1]; t.prepend(i); }
    if (m.kind === 'banner' && m.args[1] && !/^#(fff|ffffff|e6e8e1)$/i.test(m.args[1])) { t.classList.add('accent'); t.style.setProperty('--accent', m.args[1]); }
    t.style.animationDuration = d + 's';
    this.el.toasts.replaceChildren(t); this.msgEnd = setTimeout(() => { t.remove(); this.msgNow = null; }, d * 1000);
  }

  renderHotbar(pl) {
    const sig = pl.inv.map((it) => (it ? `${it.kind}${it.id}${it.count}` : '-')).join('|') + pl.sel + `|${pl.grenades}|${pl.smokes}|${pl.flashes}|${pl.c4s}|${pl.tubes}`;
    if (sig === this.hotbarSig) return;
    this.hotbarSig = sig;
    let html = '';
    pl.inv.forEach((it, i) => {
      const sel = pl.sel === i + 1 ? 'sel' : '';
      if (!it) { html += `<div class="slot empty ${sel}" data-i="${i}"><span class="k">${i + 1}</span></div>`; return; }
      const r = RARITY[itemRarity(it)];
      const icon = it.kind === 'weapon' ? (ICONS[it.id] || ICONS.ar) : ICONS[it.id];
      const n = it.kind === 'throw' ? pl.throwCount(it.id) : it.id === 'at4' ? pl.tubes : it.kind === 'coin' ? '∞' : null;
      const cnt = n != null ? `<span class="cnt">${n}</span>` : '';
      const key = i < 9 ? i + 1 : ['-', '='][i - 9]; // (0 is the crate he hides under)
      html += `<div class="slot ${sel}${n === 0 ? ' out' : ''}" data-i="${i}" style="--rc:${r.color}"><span class="k">${key}</span><div class="ic">${icon}</div>${cnt}</div>`;
    });
    this.el.hotbar.innerHTML = html;
  }

  update(dt) {
    const g = this.g, pl = g.player, cam = pl.scoped ? g.scope.aim : g.camera;
    // vitals
    const top = pl.maxHealth, hp = pl.health / top * 100; setStyle(this.el.healthWrap, 'width', `${top}%`); setStyle(this.el.healthBar, 'width', `${hp}%`); setStyle(this.el.healthTrail, 'width', `${hp}%`); // (a longer bar when he has eaten: supplies.js)
    if (!this.el.fit) { this.el.fit = document.createElement('div'); this.el.fit.id = 'fit'; this.el.healthWrap.appendChild(this.el.fit); } g.supplies.show(this.el.fit);
    this.el.healthWrap.classList.toggle('low', pl.alive && pl.health < 30);
    setText(this.el.healthTxt, Math.ceil(pl.health));
    setStyle(this.el.shieldBar, 'width', `${pl.shield}%`);
    setStyle(this.el.shieldTrail, 'width', `${pl.shield}%`);
    setText(this.el.shieldTxt, Math.ceil(pl.shield));
    // over the item bar, side by side: a red tag while he is hurt at all, until a dressing goes on; an orange one while a plate is broken
    if (!this.el.bleed) { this.el.bleed = document.createElement('div'); this.el.bleed.id = 'bleed'; this.el.plate = document.createElement('div'); this.el.plate.id = 'plate'; const t = document.createElement('div'); t.id = 'tags'; t.append(this.el.bleed, this.el.plate); document.getElementById('vitals').appendChild(t); }
    // (they are the buttons too: tapped or held, or with U and I, it goes on. The orange one fills as the plate goes in; for a bandage both are put away until it is on, so that nothing is in front of his hands)
    const can = pl.canDress(), on = pl.dressing === 'bandage', bl = !pl.hurt || !pl.dressings || on ? '' : `INJURED${can ? ` <i>press ${fingers() ? '' : '<b>U</b> '}to apply bandage</i> <em>${pl.dressings}</em>` : ''}`;
    setHTML(this.el.bleed, padKeys(bl)); setStyle(this.el.bleed, 'display', bl ? 'block' : 'none');
    this.el.bleed.classList.toggle('can', can);
    const put = pl.canPlate(), going = pl.dressing === 'shield_s' && pl.useT > 0, pt = on || !pl.cracked || !(pl.plates || going) ? '' : going ? 'REPLACING PLATE' : `BROKEN PLATE${put ? ` <i>press ${fingers() ? '' : '<b>I</b> '}to replace</i> <em>${pl.plates}</em>` : ''}`; // (nothing to put it right with: nothing said)
    setHTML(this.el.plate, padKeys(pt)); setStyle(this.el.plate, 'display', pt ? 'block' : 'none');
    this.el.plate.classList.toggle('can', put); this.el.plate.classList.toggle('on', going); if (pt) this.el.plate.style.setProperty('--k', `${going ? Math.min(100, pl.useT / HEALS.shield_s.time * 100).toFixed(1) : 0}%`);

    this.renderHotbar(pl);
    if (!fingers()) { const n = pl.alive && !g.recon.busy ? g.campaign.c4.count : 0; if (!this.el.deto) { this.el.deto = document.createElement('div'); this.el.deto.id = 'deto'; document.getElementById('rightbottom').prepend(this.el.deto); } setHTML(this.el.deto, padKeys(`<b>K</b> DETONATE <i>${n}</i>`)); setStyle(this.el.deto, 'display', n ? 'block' : 'none'); } else if (this.el.deto) setStyle(this.el.deto, 'display', 'none');
    const held = pl.held();
    // motorbike ability: cooldown badge, and a speedometer while riding
    const bikeTxt = pl.bikeCd > 0 ? `<b>B</b> Motorbike <i>${Math.ceil(pl.bikeCd)}s</i>` : '<b>B</b> Motorbike';
    setHTML(this.el.bikeAb, padKeys(bikeTxt));
    this.el.bikeAb.classList.toggle('ready', pl.bikeCd <= 0);
    if (pl.riding && !(pl.aboard && held && held.kind === 'weapon' && g.time - (pl.mountedAt || 0) > 5)) {
      setHTML(this.el.ammo, `${pl.ride.heli ? '' : `<span class="mag">${Math.round(Math.abs(pl.ride.speed) * 3.6)}</span><span class="res">km/h</span>`}<div class="wname">${pl.ride.heli ? (fingers() ? '' : padText('MH-6 Little Bird · Space climb · C descend')) : fingers() ? `${pl.ride.name} · stick out to boost · ▲ brake` : `${pl.ride.name} · ${padText('Shift boost · Space brake')}`}</div>`);
    } else if (held && held.kind === 'weapon') {
      const low = held.mag <= Math.floor(WEAPONS[held.id].mag * 0.27) ? ' low' : '';
      const fm = `<em class="fm">${CALIBRES[WEAPONS[held.id].cal].name}${WEAPONS[held.id].auto ? ' · ' + (held.semi ? 'SEMI' : 'AUTO') : ''}</em>`;
      setHTML(this.el.ammo, `<span class="mag${low}">${held.mag}</span><span class="res">/ ${pl.res[WEAPONS[held.id].cal]}</span><div class="wname" style="color:${RARITY[0].color}">${itemName(held)} ${fm}</div>${pl.aboard ? `<div class="wname">${Math.round(Math.abs(pl.ride.speed) * 3.6)} km/h</div>` : ""}`);
    } else if (held && held.id === 'c4') {
      const n = g.campaign.c4.count; setHTML(this.el.ammo, `<span class="mag">${pl.c4s}</span><div class="wname">C4 · ${n ? `${n} planted` : 'sticks to anything'}</div>`);
    } else if (held && held.kind === 'throw') {
      setHTML(this.el.ammo, `<span class="mag">${pl.throwCount(held.id)}</span><div class="wname">${itemName(held)} · hold to aim, release to throw</div>`);
    } else if (held && held.kind === 'coin') {
      setHTML(this.el.ammo, `<div class="wname">Bullet casing · hold to aim, release to throw</div>`);
    } else {
      setHTML(this.el.ammo, `<div class="wname">Combat knife</div>`);
    }
    // crosshair
    const scoped = pl.scoped;
    // drawn all but invisibly at first, so the first scope-in has it ready
    setStyle(this.el.scope, 'opacity', scoped ? '1' : g.time < 2 ? '0.01' : '0');
    const spreadPx = pl.currentSpread() / (cam.fov * Math.PI / 180) * window.innerHeight;
    const heli = pl.alive && pl.riding && pl.ride.heli && !pl.ride.landed && !pl.ride.dead && pl.pos.y - g.world.heightAt(pl.pos.x, pl.pos.z) > 4, gap = heli ? 6 : Math.max(4, spreadPx);
    const gs = `${gap.toFixed(1)}px`; if (this.el.cross._gap !== gs) { this.el.cross._gap = gs; this.el.cross.style.setProperty('--gap', gs); }
    const dot = !heli && g.state === 'play' && pl.overShoulder; setStyle(this.el.cross, 'display', heli || dot ? 'block' : 'none'); if (this.el.cross._dot !== dot) { this.el.cross._dot = dot; this.el.cross.classList.toggle('pt', dot); if (dot) setStyle(this.el.cross, 'transform', 'none'); } if (this.el.cross._box !== heli) { this.el.cross._box = heli; this.el.cross.classList.toggle('box', !!heli); } // on foot, over the shoulder, a small dot where the round will go (down the sights, the sights); flying, the helicopter's gun sight

    if (heli) { const p = pl.ride.dot(dt); setStyle(this.el.cross, 'transform', `translate(${(p.x * window.innerWidth / 2).toFixed(1)}px, ${(-p.y * window.innerHeight / 2).toFixed(1)}px)`); }

    g.recon.hud(cam);
    g.campaign.hud(cam);

    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) this.el.hit.className = ''; }
    this.el.hud.classList.toggle('over', g.state === 'over' || !pl.alive);

    if (!pl.rest && !(pl.ship && pl.ship.dark) && !(this.blackRate > 0) && this.blackV > 0) this.blackRate = 3; // the rest was cut short some other way
    if (this.blackRate > 0) this.blackV = Math.max(0, (this.blackV || 0) - this.blackRate * dt);
    if (!this.el.black) { this.el.black = document.createElement('div'); this.el.black.id = 'blackout'; document.body.appendChild(this.el.black); }
    setStyle(this.el.black, 'opacity', String(Math.round((this.blackV || 0) * 100) / 100));
    this.map.update(this.mapOpen);
    if (this.el.loc && this.el.loc.style.display !== 'none') this.el.loc.style.display = 'none'; // no place name under the minimap
  }

  progress(label, frac, bar = true) { // (bar: false where something else shows how far along it is)
    const p = this.el.progress;
    const busy = frac != null;
    if (this._busy !== busy) { this._busy = busy; document.getElementById('hud').classList.toggle('busy', busy); }
    if (!busy || !bar) { setStyle(p, 'display', 'none'); return; }
    setStyle(p, 'display', 'block');
    // a task (copying, cutting, setting a charge) gets a solid panel saying what is going on and how far along
    // it is; opening a box just the thin bar, as the hands show what is being done
    const task = !!label && label !== 'Reloading', txt = task ? `<span>${label}…</span><em>${Math.floor(Math.min(1, frac) * 100)}%</em>` : '';
    if (p._task !== task) { p._task = task; p.classList.toggle('task', task); }
    if (p._txt !== txt) { p._txt = txt; p.querySelector('.label').innerHTML = txt; }
    const w = `${(Math.min(1, frac) * 100).toFixed(1)}%`;
    if (p._w !== w) { p._w = w; p.querySelector('.bar i').style.width = w; }
  }
  prompt(html, low = false) {
    if (this.el.prompt._low !== low) { this.el.prompt._low = low; this.el.prompt.classList.toggle('low', low); }
    const sig = PAD.on ? PAD.sig : ''; if (this.promptRaw !== html || this.promptSig !== sig) { this.promptRaw = html; this.promptSig = sig; this.promptShown = padKeys(touchKeys(html)); }
    setHTML(this.el.prompt, this.promptShown || '');
    setStyle(this.el.prompt, 'display', html && this.promptShown ? 'block' : 'none');
  }
}
