// DOM heads-up display: vitals, hotbar, minimap, prompts, damage numbers.
import * as THREE from 'three';
import { RARITY, WEAPONS, HEALS, CALIBRES, itemRarity, itemName } from './weapons.js';
import { HALF } from './world.js';
import { clamp } from './util.js';
import { touchKeys, TOUCH } from './touch.js';

export const ICONS = {
  frag: '<svg viewBox="16 -1 64 42"><path d="M48 1 L51.1 10.8 L58.6 5.3 L55.5 14 L69.1 10.2 L59.8 17.5 L68 20 L57.7 22.1 L68 29.2 L56.2 26.5 L59.9 36.5 L51.1 29.2 L48 36.5 L45.3 28 L35.8 36.9 L39.4 26.9 L29.6 28.5 L37.7 22.2 L25.5 20 L37.1 17.7 L26.9 10.2 L39.4 13.1 L37.7 5.7 L45.3 12Z" fill="currentColor"/><path d="M48 13 L50.1 16.8 L54.8 15.3 L53 19.3 L57.6 21 L53 22.7 L54.8 26.7 L50.1 25.2 L48 29 L45.9 25.2 L41.2 26.7 L43 22.7 L38.4 21 L43 19.3 L41.2 15.3 L45.9 16.8Z" fill="#000" opacity=".38"/></svg>',
  smoke: '<svg viewBox="16 -1 64 42"><g fill="currentColor"><circle cx="34" cy="25" r="8"/><circle cx="44" cy="17" r="10"/><circle cx="56" cy="15" r="9"/><circle cx="65" cy="22" r="8"/><circle cx="58" cy="28" r="8"/><circle cx="46" cy="28" r="9"/><circle cx="26" cy="30" r="5"/><circle cx="72" cy="29" r="5"/><rect x="26" y="28" width="46" height="7" rx="3.5"/></g></svg>',
  flash: '<svg viewBox="16 -1 64 42"><path d="M49.6 20 L49.8 20.3 L49.9 20.7 L49.9 21.2 L49.8 21.6 L49.5 22.1 L49.1 22.5 L48.5 22.8 L47.8 23 L47.1 23.1 L46.2 23.1 L45.4 22.9 L44.6 22.5 L43.9 22 L43.3 21.3 L42.9 20.4 L42.6 19.5 L42.6 18.5 L42.9 17.5 L43.4 16.6 L44.1 15.7 L45.1 14.9 L46.3 14.3 L47.7 13.9 L49.1 13.8 L50.6 13.9 L52.1 14.3 L53.5 15 L54.8 16 L55.8 17.2 L56.5 18.5 L56.9 20.1 L56.9 21.6 L56.6 23.2 L55.9 24.8 L54.7 26.2 L53.3 27.4 L51.5 28.4 L49.5 29 L47.4 29.3 L45.1 29.2 L43 28.7 L40.9 27.8 L39 26.5 L37.5 24.9 L36.3 23.1 L35.6 21 L35.4 18.8 L35.7 16.6 L36.6 14.4 L38 12.4 L39.8 10.6 L42 9.2 L44.6 8.2 L47.4 7.7 L50.4 7.6 L53.3 8.1 L56.1 9.1 L58.6 10.6 L60.8 12.5 L62.5 14.8 L63.7 17.4 L64.2 20.2 L64 23 L63.2 25.8 L61.7 28.5 L59.6 30.9 L57 32.8 L53.9 34.3 L50.4 35.2 L46.8 35.6 L43.2 35.2 L39.6 34.3 L36.3 32.7 L33.4 30.5 L31 27.8 L29.3 24.8 L28.4 21.4 L28.2 18 L28.9 14.5 L30.3 11.2 L32.6 8.2 L35.5 5.6 L39 3.5 L43 2.1 L47.3 1.4 L51.7 1.4 L56 2.3 L60.1 3.9 L63.8 6.2 L66.9 9.1 L69.3 12.5 L70.8 16.3 L71.4 20.4 L71.1 24.5 L69.8 28.5 L67.5 32.3" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><g fill="currentColor"><path d="M22 2 L23.6 5.8 L27.7 6.1 L24.6 8.8 L25.5 12.9 L22 10.7 L18.5 12.9 L19.4 8.8 L16.3 6.1 L20.4 5.8Z"/><path d="M74 1.5 L75.5 5 L79.2 5.3 L76.4 7.8 L77.2 11.4 L74 9.5 L70.8 11.4 L71.6 7.8 L68.8 5.3 L72.5 5Z"/><path d="M75 28.5 L76.2 31.4 L79.3 31.6 L76.9 33.6 L77.6 36.6 L75 35 L72.4 36.6 L73.1 33.6 L70.7 31.6 L73.8 31.4Z"/><path d="M21 29 L22.1 31.5 L24.8 31.8 L22.7 33.6 L23.4 36.2 L21 34.8 L18.6 36.2 L19.3 33.6 L17.2 31.8 L19.9 31.5Z"/></g></svg>',
  ar: '<svg viewBox="0 0 96 40"><path d="M2 14h50l3-4h14v5h20v6H70l-4 3H52l-3 14h-8l1-12H30l-6 9h-9l5-10H8v-4H2z" fill="currentColor"/></svg>',
  smg: '<svg viewBox="0 0 96 40"><path d="M14 13h40l3-3h9v4h26v6H68l-4 4H52l-2 12h-8l1-12H32l-5 9h-9l4-9h-8z" fill="currentColor"/></svg>',
  sniper: '<svg viewBox="0 0 96 40"><path d="M2 16h6v12H2zM8 17h14v3H8zM22 15h50v7H22zM30 22h6l-3 10h-6zM42 22h10v11H42z" fill="currentColor"/><rect x="72" y="16" width="22" height="3" rx="1" fill="currentColor"/><rect x="34" y="8" width="22" height="6" rx="2" fill="currentColor"/><rect x="40" y="14" width="4" height="4" fill="currentColor"/></svg>',
  pistol: '<svg viewBox="0 0 96 40"><path d="M4 12h34v7H4zM38 9h40v10H38zM62 19h17l7 18H70z" fill="currentColor"/><path d="M48 19v8h14" fill="none" stroke="currentColor" stroke-width="3"/></svg>',
  // a squat pistol with the sonar mark beside it
  lure: '<svg viewBox="0 0 96 40"><path d="M10 9h44v12H10zM2 12h8v6H2zM32 21h14l6 17H38z" fill="currentColor"/><circle cx="66" cy="15" r="2.6" fill="currentColor"/><path d="M71 9a9 9 0 0 1 0 12M76 5a15 15 0 0 1 0 20M81 1a21 21 0 0 1 0 28" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
  coin: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="23" fill="none" stroke="currentColor" stroke-width="5"/><path d="M32 18 L42 32 L32 46 L22 32Z" fill="currentColor"/></svg>',
  // a bandage strip with its pad, and a red medical cross on it
  bandage: '<svg viewBox="0 0 64 64"><g transform="rotate(-45 32 32)"><rect x="3" y="19" width="58" height="26" rx="13" fill="currentColor"/><rect x="19.5" y="21.5" width="25" height="21" rx="3" fill="#123" opacity=".22"/><g fill="#123" opacity=".55"><circle cx="10" cy="28" r="1.8"/><circle cx="10" cy="36" r="1.8"/><circle cx="15" cy="32" r="1.8"/><circle cx="54" cy="28" r="1.8"/><circle cx="54" cy="36" r="1.8"/><circle cx="49" cy="32" r="1.8"/></g></g><path d="M28.5 21h7v7.5h7.5v7h-7.5v7.5h-7v-7.5h-7.5v-7h7.5z" fill="#e0281e" stroke="#123" stroke-width="1.2" stroke-linejoin="round"/></svg>',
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
    this.el = {
      hud: $('hud'), cross: $('crosshair'), hit: $('hitmarker'), dmgdir: $('dmgdir'), vignette: $('vignette'), scope: $('scope'),
      mini: $('minimap'), loc: $('loc'), banner: $('banner'),
      prompt: $('prompt'), progress: $('progress'), shieldBar: document.querySelector('#vitals .shield i'), shieldTxt: document.querySelector('#vitals .shield span'),
      healthBar: document.querySelector('#vitals .health i'), healthTxt: document.querySelector('#vitals .health span'),
      ammo: $('ammo'), hotbar: $('hotbar'), bikeAb: $('bikeAb'),
      bigmap: $('bigmap'), toasts: $('toasts'), center: $('centerMsg'),
      shieldTrail: document.querySelector('#vitals .shield b'), healthTrail: document.querySelector('#vitals .health b'),
      healthWrap: document.querySelector('#vitals .health'),
    };
    // a small pool of damage-direction arcs so hits from two sides both show up
    this.dirs = [];
    for (let i = 0; i < 4; i++) {
      const d = document.createElement('div'); d.className = 'ind'; d.innerHTML = '<div class="arc"></div>';
      this.el.dmgdir.appendChild(d);
      this.dirs.push({ el: d, x: 0, z: 0, t: 0 });
    }
    // start the bars at their real values so nothing animates in when the HUD first appears
    for (const [el, w] of [[this.el.shieldBar, '0%'], [this.el.shieldTrail, '0%'], [this.el.healthBar, '100%'], [this.el.healthTrail, '100%']]) setStyle(el, 'width', w);
    this.miniCtx = this.el.mini.getContext('2d');
    this.bigCanvas = this.el.bigmap.querySelector('canvas');
    this.bigCtx = this.bigCanvas.getContext('2d');
    this.hitT = 0; this.vigT = 0;
    this.hotbarSig = '';
    this._v = new THREE.Vector3();
    this.mapOpen = false;
  }

  renderMapImage() {
    const W = this.g.world, N = 900, M = 2 * HALF;
    const c = document.createElement('canvas'); c.width = N; c.height = N;
    const x = c.getContext('2d');
    const img = x.createImageData(N, N);
    const col = new THREE.Color();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const wx = -HALF + (i + 0.5) * (M / N), wz = -HALF + (j + 0.5) * (M / N);
      const h = W.heightAt(wx, wz);
      // hill shading lit from the north-west
      const hx = W.heightAt(wx + 1.5, wz) - W.heightAt(wx - 1.5, wz), hz = W.heightAt(wx, wz + 1.5) - W.heightAt(wx, wz - 1.5);
      W.colorAt(wx, wz, col);
      col.convertLinearToSRGB();
      const shade = clamp(0.92 - (hx + hz) * 0.06 + h * 0.0025, 0.6, 1.25);
      let r = col.r * shade, g = col.g * shade, b = col.b * shade;
      const L = W.lakeAt(wx, wz, 0.95);
      if (L && h < L.level) { if (L.murky) { r = 0.3; g = 0.45; b = 0.33; } else { r = 0.25; g = 0.62; b = 0.85; } }
      const k = (j * N + i) * 4;
      img.data[k] = r * 255; img.data[k + 1] = g * 255; img.data[k + 2] = b * 255; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const s = N / M;
    x.fillStyle = 'rgba(25,60,25,0.45)';
    x.strokeStyle = 'rgba(206,190,150,0.8)'; x.lineWidth = 2.2; x.lineCap = 'round'; for (const p of W.paths) { x.beginPath(); x.moveTo((p[0] + HALF) * s, (p[1] + HALF) * s); x.lineTo((p[2] + HALF) * s, (p[3] + HALF) * s); x.stroke(); }
    for (const t of W.trees) x.fillRect((t.x + HALF) * s - 0.7, (t.z + HALF) * s - 0.7, 1.4, 1.4);
    x.fillStyle = '#e9e2d0';
    for (const f of W.footprints) x.fillRect((f.minX + 1 + HALF) * s, (f.minZ + 1 + HALF) * s, (f.maxX - f.minX - 2) * s, (f.maxZ - f.minZ - 2) * s);
    this.mapImg = c;
  }

  drawMap(ctx, size, centerX, centerZ, viewM, full, focus) {
    const g = this.g, s = size / viewM;
    const toX = (wx) => (wx - centerX) * s + size / 2, toY = (wz) => (wz - centerZ) * s + size / 2;
    ctx.save();
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#56663d'; ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.mapImg, toX(-HALF), toY(-HALF), 2 * HALF * s, 2 * HALF * s);
    if (full) {
      // region names, large and faint, under the location labels
      ctx.font = 'italic bold 20px Arial, sans-serif'; ctx.textAlign = 'center';
      for (const r of g.world.regionLabels()) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillText(r.name.toUpperCase(), toX(r.x) + 1, toY(r.z) + 1);
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillText(r.name.toUpperCase(), toX(r.x), toY(r.z));
      }
      ctx.font = 'bold 11px "Arial Black", Arial, sans-serif';
      for (const p of g.world.pois) {
        if (p.type === 'base') continue;
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(p.name.toUpperCase(), toX(p.x) + 1, toY(p.z) + 1);
        ctx.fillStyle = '#fff'; ctx.fillText(p.name.toUpperCase(), toX(p.x), toY(p.z));
      }
    }
    // bases: a red diamond while hostile, green once liberated, a question mark until found
    ctx.textAlign = 'center';
    for (const b of g.campaign.bases) {
      const x = toX(b.poi.x), y = toY(b.poi.z), r = full ? 9 : 7;
      if (b.known && !b.cleared) { const h = (b.poi.half + 4) * s; ctx.fillStyle = 'rgba(200,50,35,0.16)'; ctx.fillRect(x - h, y - h, h * 2, h * 2); ctx.strokeStyle = 'rgba(220,60,40,0.55)'; ctx.lineWidth = 1; ctx.strokeRect(x - h, y - h, h * 2, h * 2); }
      ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
      ctx.fillStyle = b.cleared ? '#5f9a5a' : b.known ? '#c8402c' : '#3a3f3d'; ctx.fill(); ctx.strokeStyle = g.campaign.current() === b ? '#e0a63a' : '#f1efe4'; ctx.lineWidth = g.campaign.current() === b ? 3 : 1.5; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px Arial'; if (!b.known) ctx.fillText('?', x, y + 3.5);
      if (full && b.known) { ctx.font = 'bold 11px Bahnschrift, Arial, sans-serif'; ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillText(b.name.toUpperCase(), x + 1, y + 24); ctx.fillStyle = b.cleared ? '#bfe0b4' : '#ffb9a8'; ctx.fillText(b.name.toUpperCase(), x, y + 23); }
    }
    for (const c of g.campaign.camps) { const x = toX(c.x), y = toY(c.z); ctx.fillStyle = '#e0a63a'; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y + 5); ctx.lineTo(x - 6, y + 5); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#14181a'; ctx.lineWidth = 1; ctx.stroke(); }
    // the teammate: a pale blue dot with the same wedge
    if (g.mate && g.mate.on && !g.player.riding) {
      const m = g.mate, x = toX(m.pos.x), y = toY(m.pos.z), r = 3.2, fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw), l = Math.hypot(fx * s, fz * s) || 1, ax = fx * s / l, az = fz * s / l;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(x, y, r + 1.3, 0, 7); ctx.fill(); ctx.fillStyle = '#7cc4ea';
      ctx.beginPath(); ctx.moveTo(x + ax * (r + 4), y + az * (r + 4)); ctx.lineTo(x - az * r, y + ax * r); ctx.lineTo(x + az * r, y - ax * r); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
    // vehicles nearby, and every enemy that has been marked
    for (const v of g.campaign.vehicles) if (v !== g.player.ride) { ctx.fillStyle = '#d9dccf'; ctx.fillRect(toX(v.pos.x) - 2.5, toY(v.pos.z) - 2.5, 5, 5); }
    // marked enemies stay on the map until they are dead: a dot with a little wedge showing which way he
    // faces. Steady red: an enemy going about his business. Yellow: investigating something. Red and slowly
    // flashing: alerted, in the fight.
    const flashOn = (performance.now() % 1200) < 700;
    for (const b of g.recon.marks.keys()) if (b.alive) {
      const x = toX(b.pos.x), y = toY(b.pos.z), r = full ? 3.2 : 3.6, hot = b.state === 'combat';
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), ax = fx * s / (Math.hypot(fx * s, fz * s) || 1), az = fz * s / (Math.hypot(fx * s, fz * s) || 1);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(x, y, r + 1.3, 0, 7); ctx.fill();
      ctx.fillStyle = b.state === 'calm' || hot ? '#e0402a' : '#f0b030';
      ctx.globalAlpha = hot && !flashOn ? 0.22 : 1;
      ctx.beginPath(); ctx.moveTo(x + ax * (r + 4.5), y + az * (r + 4.5)); ctx.lineTo(x - az * r, y + ax * r); ctx.lineTo(x + az * r, y - ax * r); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    }
    // enemies heard firing and not marked: where the shots came from, a dot ringed so it reads as heard,
    // full for 3 s, then fading out over the next 5
    const now = g.time;
    for (const [b, sh] of g.recon.shots) {
      const age = now - sh.t;
      if (!b.alive || age > 8) { g.recon.shots.delete(b); continue; }
      if (g.recon.marks.has(b)) continue; // tracked already
      const x = toX(sh.x), y = toY(sh.z), r = full ? 3.2 : 3.6, k = age < 3 ? 1 : 1 - (age - 3) / 5;
      const fx = -Math.sin(sh.yaw), fz = -Math.cos(sh.yaw), ax = fx * s / (Math.hypot(fx * s, fz * s) || 1), az = fz * s / (Math.hypot(fx * s, fz * s) || 1);
      ctx.globalAlpha = k * 0.6; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, y, r + 1.3, 0, 7); ctx.fill();
      ctx.globalAlpha = k; ctx.fillStyle = '#ff3b26';
      ctx.beginPath(); ctx.moveTo(x + ax * (r + 4.5), y + az * (r + 4.5)); ctx.lineTo(x - az * r, y + ax * r); ctx.lineTo(x + az * r, y - ax * r); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ff3b26'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, r + 3.5 + (age < 0.4 ? (0.4 - age) * 10 : 0), 0, 7); ctx.stroke(); // a ring: heard, with a pulse as each shot lands
      ctx.globalAlpha = 1;
    }
    // alarm posts of the bases found so far: a red bell while it works, struck through once shot out
    if (g.campaign.alarms) for (const a of g.campaign.alarms.list) {
      if (!a.base.known || a.base.cleared) continue;
      const x = toX(a.pos.x), y = toY(a.pos.z);
      ctx.fillStyle = a.dead ? '#6b6f6a' : '#ff3b26'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x - 4, y + 3); ctx.quadraticCurveTo(x - 4, y - 5, x, y - 5); ctx.quadraticCurveTo(x + 4, y - 5, x + 4, y + 3); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y + 4, 1.4, 0, 7); ctx.fill();
      if (a.dead) { ctx.strokeStyle = '#ff3b26'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.stroke(); }
    }
    // parked motorbike
    const bk = g.player.bike;
    if (bk && bk !== g.player.ride && g.player.alive) {
      const bx = toX(bk.pos.x), by = toY(bk.pos.z);
      ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(bx, by, 5, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#000'; ctx.font = 'bold 8px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('B', bx, by + 0.5);
      ctx.textBaseline = 'alphabetic';
    }
    // the waypoint, and on the open map the cursor
    const wp = g.campaign.waypoint;
    if (wp) {
      const x = toX(wp.x), y = toY(wp.z);
      ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 16); ctx.stroke();
      ctx.strokeStyle = '#7fd0ff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 16); ctx.stroke();
      ctx.fillStyle = '#7fd0ff'; ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x + 9, y - 12.5); ctx.lineTo(x, y - 9); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke();
      if (full) { const d = Math.round(Math.hypot(wp.x - focus.pos.x, wp.z - focus.pos.z)); ctx.font = 'bold 11px Bahnschrift, Arial, sans-serif'; ctx.fillStyle = '#000'; ctx.fillText(`${d} m`, x + 1, y + 13); ctx.fillStyle = '#bfe6ff'; ctx.fillText(`${d} m`, x, y + 12); }
    }
    // the objectives: the site in hand from afar, each task left to do once there. Off the edge of the
    // minimap, held at the rim with a notch pointing the way.
    const C = g.campaign, tb = C.current();
    if (tb && g.player.alive) {
      const there = C.dist(tb) < tb.poi.half + 25, pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
      const marks = there ? tb.tasks.filter((t) => !t.done).map((t) => (t.kind === 'boss' ? tb.boss : t.pos)) : [tb.poi];
      for (const p of marks) {
        let x = toX(p.x), y = toY(p.z); const m = 11, cx = size / 2, cy = size / 2;
        const out = !full && (x < m || y < m || x > size - m || y > size - m);
        if (out) { const dx = x - cx, dy = y - cy, k = Math.min((cx - m) / Math.abs(dx || 1e-6), (cy - m) / Math.abs(dy || 1e-6)); x = cx + dx * k; y = cy + dy * k; }
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.stroke();
        ctx.lineWidth = 2.2; ctx.strokeStyle = '#ffd257'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.stroke();
        ctx.fillStyle = '#ffd257'; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill();
        ctx.globalAlpha = 0.6 * (1 - pulse); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 7 + pulse * 7, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
        if (out) { const a = Math.atan2(y - cy, x - cx); ctx.fillStyle = '#ffd257'; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12); ctx.lineTo(x + Math.cos(a + 0.5) * 8.5, y + Math.sin(a + 0.5) * 8.5); ctx.lineTo(x + Math.cos(a - 0.5) * 8.5, y + Math.sin(a - 0.5) * 8.5); ctx.closePath(); ctx.fill(); }
      }
    }
    if (full && this.cur) {
      const x = toX(this.cur.x), y = toY(this.cur.z);
      ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 12, y); ctx.lineTo(x - 4, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 12, y); ctx.moveTo(x, y - 12); ctx.lineTo(x, y - 4); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 12); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    // player arrow, blue; on the big map a square blinks round it now and then so it is found at a glance
    const pl = focus;
    const ax = toX(pl.pos.x), ay = toY(pl.pos.z);
    if (full) {
      const t = (performance.now() / 1000) % 1.6; // a blink every 1.6 s: the square snaps in and fades as it opens out
      if (t < 0.9) {
        const k = t / 0.9, h = 11 + k * 9, a = (1 - k) * 0.95;
        ctx.lineWidth = 3.5; ctx.strokeStyle = `rgba(0,0,0,${(a * 0.6).toFixed(3)})`; ctx.strokeRect(ax - h, ay - h, h * 2, h * 2);
        ctx.lineWidth = 2; ctx.strokeStyle = `rgba(120,200,255,${a.toFixed(3)})`; ctx.strokeRect(ax - h, ay - h, h * 2, h * 2);
      }
    }
    ctx.translate(ax, ay); ctx.rotate(-pl.yaw);
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath();
    ctx.fillStyle = '#2f8dff'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }

  // a cursor on the open map; a click drops a waypoint there, or picks one up again
  mapCursor(input) {
    const g = this.g, k = (2 * HALF + 30) / 760 * 0.9, c = this.cur;
    c.x = clamp(c.x + input.dx * k, -HALF, HALF); c.z = clamp(c.z + input.dy * k, -HALF, HALF);
    const C = g.campaign, w = C.waypoint;
    if (input.mPressed.l) {
      if (w && Math.hypot(w.x - c.x, w.z - c.z) < 45) { C.waypoint = null; g.audio.click(); }
      else { C.waypoint = { x: c.x, z: c.z }; g.audio.click(); }
    } else if (input.mPressed.r && w) { C.waypoint = null; g.audio.click(); }
  }
  // how many metres the open map spans, edge to edge
  mapSpan() { return 2 * HALF + 30; }
  toggleMap() {
    this.mapOpen = !this.mapOpen;
    if (this.mapOpen) { const p = this.g.player.pos; this.cur = { x: p.x, z: p.z }; }
    this.el.bigmap.classList.toggle('hidden', !this.mapOpen);
  }

  // no hit markers: whether a round told is for the eye to judge, from how the enemy reacts
  hitmarker() {}

  // Remember where the hit came from; the arc keeps pointing there as you turn.
  // no direction arc: where the fire comes from is for the ears (the shot is panned) and the eyes
  damageFrom(fromPos) {
    return;
    let slot = this.dirs.find((d) => d.t > 0 && Math.hypot(d.x - fromPos.x, d.z - fromPos.z) < 4);
    if (!slot) slot = this.dirs.reduce((a, b) => (b.t < a.t ? b : a));
    slot.x = fromPos.x; slot.z = fromPos.z; slot.t = 1.4;
  }
  hurtFlash() { this.vigT = 0.5; }
  // the whole screen to black (0 to 1), held there by whoever calls it each frame; unblack fades it off
  blackout(v) { this.blackV = v; this.blackRate = 0; }
  unblack(sec) { this.blackRate = 1 / sec; }


  // Messages: one at a time, in one place high on the screen, each long enough to read. Banners, centre
  // messages and toasts all wait their turn; the same message twice is shown once, and if small notes pile
  // up the oldest of them are skipped (the big ones never are).
  banner(text, color = '#fff') { this._say('banner', [text, color], 3.0, true); }
  center(text, sub = '') { this._say('center', [text, sub], sub ? 3.2 : 2.6, true); }
  toast(text, secs = 1.8) { this._say('toast', [text], Math.max(2.3, secs), false); }
  _say(kind, args, dur, big) {
    const q = this.msgQ || (this.msgQ = []), key = kind + '|' + args.join('|');
    if (this.msgNow === key || q.some((m) => m.key === key)) return;
    if (!big) { const small = q.filter((m) => !m.big); if (small.length >= 3) q.splice(q.indexOf(small[0]), 1); }
    q.push({ kind, args, dur, key, big });
    if (!this.msgBusy) this._nextMsg();
  }
  _nextMsg() {
    const m = this.msgQ.shift();
    if (!m) { this.msgBusy = false; this.msgNow = null; return; }
    this.msgBusy = true; this.msgNow = m.key;
    const d = this.msgQ.length >= 2 ? Math.max(1.8, m.dur * 0.75) : m.dur; // a little quicker when more are waiting
    // one look for every message (alarm, site cleared, objective done, hints): the toast panel. A banner may carry
    // an accent colour, shown as a stripe down its left edge; a centre message has a second, smaller line.
    const t = document.createElement('div'); t.className = 'toast';
    if (m.kind === 'center') {
      const a = document.createElement('div'); a.className = 'tt'; a.textContent = m.args[0]; t.append(a);
      if (m.args[1]) { const s = document.createElement('div'); s.className = 'ts'; s.textContent = m.args[1]; t.append(s); }
    } else t.textContent = m.args[0];
    if (m.kind === 'banner' && m.args[1] && !/^#(fff|ffffff|e6e8e1)$/i.test(m.args[1])) { t.classList.add('accent'); t.style.setProperty('--accent', m.args[1]); }
    t.style.animationDuration = d + 's';
    this.el.toasts.replaceChildren(t); setTimeout(() => t.remove(), d * 1000);
    setTimeout(() => this._nextMsg(), d * 1000 + 180);
  }

  renderHotbar(pl) {
    const lure = pl.inv.find((x) => x && x.id === 'lure'), darts = lure ? lure.mag + pl.res.dart : 0;
    const sig = pl.inv.map((it) => (it ? `${it.kind}${it.id}${it.count}` : '-')).join('|') + pl.sel + `|${pl.grenades}|${pl.smokes}|${pl.flashes}|${darts}`;
    if (sig === this.hotbarSig) return;
    this.hotbarSig = sig;
    let html = '';
    pl.inv.forEach((it, i) => {
      const sel = pl.sel === i + 1 ? 'sel' : '';
      if (!it) { html += `<div class="slot empty ${sel}" data-i="${i}"><span class="k">${i + 1}</span></div>`; return; }
      const r = it.kind === 'coin' ? { color: '#e0a63a' } : RARITY[itemRarity(it)];
      const icon = it.kind === 'weapon' ? (ICONS[it.id] || ICONS.ar) : ICONS[it.id];
      const n = it.kind === 'heal' ? it.count : it.kind === 'throw' ? pl.throwCount(it.id) : it.id === 'lure' ? it.mag + pl.res.dart : null;
      const cnt = n != null ? `<span class="cnt">${n}</span>` : '';
      const key = i < 9 ? i + 1 : ['0', '-', '='][i - 9];
      html += `<div class="slot ${sel}${n === 0 ? ' out' : ''}" data-i="${i}" style="--rc:${r.color}"><span class="k">${key}</span><div class="ic">${icon}</div>${cnt}</div>`;
    });
    this.el.hotbar.innerHTML = html;
  }

  update(dt) {
    const g = this.g, pl = g.player, cam = pl.scoped ? g.scope.aim : g.camera;
    // vitals
    setStyle(this.el.healthBar, 'width', `${pl.health}%`);
    setStyle(this.el.healthTrail, 'width', `${pl.health}%`);
    this.el.healthWrap.classList.toggle('low', pl.alive && pl.health < 30);
    setText(this.el.healthTxt, Math.ceil(pl.health));
    setStyle(this.el.shieldBar, 'width', `${pl.shield}%`);
    setStyle(this.el.shieldTrail, 'width', `${pl.shield}%`);
    setText(this.el.shieldTxt, Math.ceil(pl.shield));
    // hurt at all: a pulsing red tag beside the bars until a dressing goes on
    if (!this.el.bleed) { this.el.bleed = document.createElement('div'); this.el.bleed.id = 'bleed'; document.getElementById('vitals').appendChild(this.el.bleed); }
    const bl = !pl.alive ? '' : Math.ceil(pl.health) < 100 ? 'BLEEDING INJURY <i>use a bandage</i>' : '';
    setHTML(this.el.bleed, bl); setStyle(this.el.bleed, 'display', bl ? 'block' : 'none');

    this.renderHotbar(pl);
    const held = pl.held();
    // motorbike ability: cooldown badge, and a speedometer while riding
    const bikeTxt = pl.bikeCd > 0 ? `<b>B</b> Motorbike <i>${Math.ceil(pl.bikeCd)}s</i>` : '<b>B</b> Motorbike';
    setHTML(this.el.bikeAb, bikeTxt);
    this.el.bikeAb.classList.toggle('ready', pl.bikeCd <= 0);
    if (pl.riding) {
      setHTML(this.el.ammo, `${pl.ride.heli ? '' : `<span class="mag">${Math.round(Math.abs(pl.ride.speed) * 3.6)}</span><span class="res">km/h</span>`}<div class="wname">${pl.ride.heli ? (TOUCH ? '' : 'MH-6 Little Bird · Space climb · C descend') : TOUCH ? `${pl.ride.name} · stick out to boost · ▲ brake` : `${pl.ride.name} · Shift boost · Space brake`}</div>`);
    } else if (held && held.kind === 'weapon') {
      const low = held.mag <= Math.ceil(WEAPONS[held.id].mag * 0.25) ? ' low' : '';
      const fm = `<em class="fm">${CALIBRES[WEAPONS[held.id].cal].name}${WEAPONS[held.id].auto ? ' · ' + (held.semi ? 'SEMI' : 'AUTO') : ''}</em>`;
      const dart = WEAPONS[held.id].dart;
      setHTML(this.el.ammo, `<span class="mag${low}">${held.mag}</span><span class="res">/ ${pl.res[WEAPONS[held.id].cal]}</span><div class="wname" style="color:${RARITY[0].color}">${dart ? `${itemName(held)} · fire a beeping dart to lure a guard away` : `${itemName(held)} ${fm}`}</div>`);
    } else if (held && held.kind === 'heal') {
      setHTML(this.el.ammo, `<span class="mag">${held.count}</span><div class="wname" style="color:${RARITY[itemRarity(held)].color}">${HEALS[held.id].name}</div>`);
    } else if (held && held.kind === 'throw') {
      setHTML(this.el.ammo, `<span class="mag">${pl.throwCount(held.id)}</span><div class="wname">${itemName(held)} · hold to aim, release to throw</div>`);
    } else if (held && held.kind === 'coin') {
      setHTML(this.el.ammo, `<span class="mag">∞</span><div class="wname" style="color:#e0a63a">Coin · hold to aim, release to throw</div>`);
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
    setStyle(this.el.cross, 'display', heli ? 'block' : 'none'); if (this.el.cross._box !== heli) { this.el.cross._box = heli; this.el.cross.classList.toggle('box', !!heli); } // on foot no crosshair (aim down the sights); flying, the helicopter's gun sight

    g.recon.hud(cam);
    g.campaign.hud(cam);

    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) this.el.hit.className = ''; }
    for (const d of this.dirs) {
      if (d.t <= 0) continue;
      d.t -= dt;
      const ang = Math.atan2(d.x - pl.pos.x, -(d.z - pl.pos.z)) + pl.yaw;
      d.el.style.transform = `rotate(${ang.toFixed(3)}rad)`;
      d.el.style.opacity = d.t > 0 ? Math.min(1, d.t).toFixed(2) : '0';
    }
    this.el.hud.classList.toggle('over', g.state === 'over' || !pl.alive);
    if (this.vigT > 0) { this.vigT -= dt; }
    if (!pl.rest && !(this.blackRate > 0) && this.blackV > 0) this.blackRate = 3; // the rest was cut short some other way
    if (this.blackRate > 0) this.blackV = Math.max(0, (this.blackV || 0) - this.blackRate * dt);
    if (!this.el.black) { this.el.black = document.createElement('div'); this.el.black.id = 'blackout'; document.body.appendChild(this.el.black); }
    setStyle(this.el.black, 'opacity', String(Math.round((this.blackV || 0) * 100) / 100));
    setStyle(this.el.suppress || (this.el.suppress = document.getElementById('suppress')), 'opacity', String(Math.round(Math.min(0.85, (pl.suppr || 0) * 0.9) * 20) / 20));
    setStyle(this.el.vignette, 'opacity', String(Math.round((Math.max(0, this.vigT * 1.6) + (pl.health < 30 && pl.alive ? 0.35 : 0)) * 20) / 20));
    // maps
    this.mapTick = (this.mapTick || 0) + 1;
    const focus = pl;
    if (this.mapTick % 4 === 0) this.drawMap(this.miniCtx, this.el.mini.width, focus.pos.x, focus.pos.z, 190, false, focus);
    if (this.el.loc && this.el.loc.style.display !== 'none') this.el.loc.style.display = 'none'; // no place name under the minimap
    if (this.mapOpen) this.drawMap(this.bigCtx, this.bigCanvas.width, 0, 0, 2 * HALF + 30, true, focus);
  }

  progress(label, frac) {
    const p = this.el.progress;
    const busy = frac != null;
    if (this._busy !== busy) { this._busy = busy; document.getElementById('hud').classList.toggle('busy', busy); }
    if (!busy) { setStyle(p, 'display', 'none'); return; }
    setStyle(p, 'display', 'block');
    // a task (copying, cutting, setting a charge) gets a solid panel saying what is going on and how far along
    // it is; reloading and healing just the thin bar, as the hands show what is being done
    const task = !!label && label !== 'Reloading', txt = task ? `<span>${label}…</span><em>${Math.floor(Math.min(1, frac) * 100)}%</em>` : '';
    if (p._task !== task) { p._task = task; p.classList.toggle('task', task); }
    if (p._txt !== txt) { p._txt = txt; p.querySelector('.label').innerHTML = txt; }
    const w = `${(Math.min(1, frac) * 100).toFixed(1)}%`;
    if (p._w !== w) { p._w = w; p.querySelector('.bar i').style.width = w; }
  }
  prompt(html, low = false) {
    if (this.el.prompt._low !== low) { this.el.prompt._low = low; this.el.prompt.classList.toggle('low', low); }
    if (this.promptRaw !== html) { this.promptRaw = html; this.promptShown = touchKeys(html); }
    setHTML(this.el.prompt, this.promptShown || '');
    setStyle(this.el.prompt, 'display', html ? 'block' : 'none');
  }
}
