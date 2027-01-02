// WebAudio sound effects. Real recordings where we have them (public/sfx, CC0 but for the diver: the Free Firearm
// Sound Library, Kenney's Impact Sounds, OpenGameArt reload foley), procedural sound otherwise and
// until the files have loaded.
import { fetchRaw, file } from './files.js';
import { inPool } from './pit.js';
const SYNTH = false; // procedural sound is off: only recordings play. true brings it back.
const VOICE_CLIPS = false; // spoken lines are off: text only until real lines are recorded. true brings the TTS clips back (move tools/voice-tts to public/voice).
const SFX = {
  // the player's guns, live rounds through suppressors, a few takes of each (CC0: scripts/cut_player_guns.py): smg an MP7,
  // pistol a 9 mm P226, sniper an army sniper's rifle, ar another with the body and bolt of an AR-15
  // the enemy's, none of them silenced: live rounds outdoors, an AK-47, an AR-15, a PPSh submachine gun and a Tikka hunting
  // rifle, a few takes of each (Free Firearm Sound Library, CC0: scripts/cut_guns.py). Every soldier has his own (weapons.js)
  e_ak: ['e_ak0', 'e_ak1', 'e_ak2'], e_car: ['e_car0', 'e_car1'], e_smgx: ['e_smgx0', 'e_smgx1', 'e_smgx2'], e_rifle: ['e_rifle0', 'e_rifle1'],
  ar: ['ar0', 'ar1', 'ar2'], smg: ['smg0', 'smg1'], pistol: ['pistol0', 'pistol1', 'pistol2'], sniper: ['sniper0', 'sniper1', 'sniper2', 'sniper3'],
  casing: ['casing0', 'casing1', 'casing2'], // a spent case thrown on the ground (CC0: scripts/cut_casing.py)
  alarm: ['alarm'],
  c4_beep: ['c4_beep'], c4_key: ['c4_key0', 'c4_key1', 'c4_key2', 'c4_key3'], c4_switch: ['c4_switch'], c4_pouch: ['c4_pouch'], // a real timer, its keys and an arming switch (CC0: scripts/cut_charge.py)
  lock_bite: ['lock_bite0', 'lock_bite1'], lock_strain: ['lock_strain0', 'lock_strain1'], lock_snap: ['lock_snap'], lock_drop: ['lock_drop'], // bolt cutters on a real padlock (CC0: scripts/cut_lock.py)
  wrap: ['wrap0', 'wrap1', 'wrap2'], wrap_pull: ['wrap_pull'], // cloth wound round a limb, and hauled tight (CC0: scripts/cut_wrap.py)
  wolf_howl: ['wolf_howl0', 'wolf_howl1'], wolf_yelp: ['wolf_yelp0'], // a wild one (CC0: scripts/cut_wolf.py)
  dog_bark: ['dog_bark0', 'dog_bark1', 'dog_bark2', 'dog_bark3', 'dog_bark4', 'dog_bark5'], dog_growl: ['dog_growl0', 'dog_growl1', 'dog_growl2'], // a real Malinois (CC0: scripts/cut_dog.py)
  zip: ['zip'], // a real zip tie pulled tight (CC0: scripts/cut_zip.py)
  gulp: ['gulp0', 'gulp1', 'gulp2'], pour: ['pour'], tin0: ['tin0'], tin1: ['tin1'], spoon: ['spoon0', 'spoon1'], // water drunk, a tin opened and eaten from (CC0: scripts/cut_supplies.py)
  velcro: ['velcro'], // the flap of the plate carrier torn open (CC0: scripts/cut_velcro.py)
  tap: ['tap0', 'tap1', 'tap2', 'tap3', 'tap4', 'tap5'], // fingertips on a phone screen (CC0)
  magout: ['magout'], magin: ['magin'], seat: ['seat'], chback: ['chback'], chfwd: ['chfwd'], boltback: ['boltback'], boltfwd: ['boltfwd'],
  explosion: ['explosion'], explosion_far: ['explosion_far'],
  hit_plate: ['hit_plate0', 'hit_plate1', 'hit_plate2'], hit_metal: ['hit_metal0', 'hit_metal1', 'hit_metal2'], glass: ['glass0', 'glass1', 'glass2'],
  drone_loop: ['drone_loop.wav'], drone_up: ['drone_up'], // a quadcopter: a seamless loop of it flying, and its rotors spinning up
  heli_loop: ['heli_loop.wav'], minigun_loop: ['minigun_loop.wav'], minigun_stop: ['minigun_stop'], // a Huey gunship; an M134 firing and spinning down
  dive_in: [0, 1, 2, 3, 4].map((i) => 'dive_in' + i), dive_out: [0, 1, 2, 3, 4].map((i) => 'dive_out' + i), // a real diver on a tank of air: in through the regulator, out in bubbles (YleArkisto, CC BY 4.0: scripts/cut_dive.py)
  boat_idle: ['boat_idle.wav'], boat_run: ['boat_run.wav'], boat_wash: ['boat_wash.wav'], // outboards: bubbling in low gear, and flat out; water torn up by a bow
  ship_engine: ['ship_engine.wav'], // a ferry's engine room (CC0: scripts/cut_ship.py)
  truck_idle: ['truck_idle.wav'], truck_drive: ['truck_drive.wav'], // a Humvee's diesel, ticking over and under way
  moto_loop: ['moto_loop.wav'], moto_rev: ['moto_rev'], // a Yamaha YZ250 two-stroke: steady running, and a rev
  // the land itself, looped quietly under everything (CC0, OpenGameArt: "park ambiences" for the wind,
  // the birdsong and the river with its frogs; Wolfgang_'s "Crickets Ambient Noise - loopable" for the night)
  amb_wind: ['amb_wind'], amb_birds: ['amb_birds'], amb_night: ['amb_night'], amb_swamp: ['amb_swamp'],
};
const SIREN = [3.0364, 15]; // where the siren's recording loops (scripts/loop_siren.py)
const VOICES = 24; // one-shot sounds at once; past that the faintest makes room (_room)
const BRIGHT = { e_ak: 0.35, e_car: 0.7, e_smgx: 0.2, e_rifle: 0.85 }; // how much crisper each enemy gun is up close: worked into a second copy of the recording as it loads
const LOUD = new Set(['ar', 'smg', 'sniper', 'pistol', 'e_ak', 'e_car', 'e_smgx', 'e_rifle', 'explosion', 'minigun_loop']); // what the ambience ducks under
for (const s of ['grass', 'concrete', 'wood', 'snow']) SFX['step_' + s] = [0, 1, 2, 3, 4].map((i) => `step_${s}${i}`);
for (const v of ['a', 'b', 'c']) SFX['pain_' + v] = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `pain_${v}${i}`); // men hit: three voices, eight takes each (CC0: scripts/cut_pain.py)
const CRY = 55;
SFX.pain_me = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `pain_me${i}`); // the player's own voice
const SPEED_OF_SOUND = 343;
export class Audio {
  constructor() {
    this.ctx = null;
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.enabled = true;
    this.volume = 0.7;
    this.beatT = 0;
  }
  setVolume(v) {
    this.volume = v;
    this._applyGain();
  }
  // silence everything while the game is paused
  setPaused(p) {
    if (p === this.paused) return;
    this.paused = p;
    this._applyGain();
  }
  _applyGain() {
    if (!this.master) return; const v = this.paused ? 0 : 0.78 * this.volume, t = this.ctx.currentTime;
    this._to(this.master.gain, v, t, 0.05); this._to(this.mask.gain, this.sunk ? v : 0, t, 0.05);
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // A little more sound kept ready than the least the phone can manage: a busy moment then cannot run it dry (the crackle, the gaps).
    this.ctx = new AC({ latencyHint: 0.035 });
    // filters worked out once a block, not once a sample: the same to the ear, a fraction of the work while one is moving
    const mk = this.ctx.createBiquadFilter.bind(this.ctx);
    this.ctx.createBiquadFilter = () => { const f = mk(); for (const q of [f.frequency, f.detune, f.Q, f.gain]) q.automationRate = 'k-rate'; return f; };
    this.master = this.ctx.createGain(); this.master.gain.value = 0.78 * this.volume;
    // a compressor on the way out, so gunfire can be loud without a volley or a blast clipping
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.2;
    // and a filter that closes down when a blast goes off close by: the world goes dull and far away
    this.deaf = this.ctx.createBiquadFilter(); this.deaf.type = 'lowpass'; this.deaf.frequency.value = 20000; this.deaf.Q.value = 0.4;
    this.dull = this.ctx.createBiquadFilter(); this.dull.type = 'lowpass'; this.dull.frequency.value = 20000; this.dull.Q.value = 0.4; // (and one for his head under water)
    this.master.connect(this.deaf).connect(this.dull).connect(comp);
    this.mask = this.ctx.createGain(); this.mask.gain.value = 0; this.mask.connect(comp); // (his own breath is in his head, not out in the water: past both filters, and only heard down there)
    // and last a ceiling: straight through at any ordinary level, rounded off above it, so however much is going on it can never clip
    const half = this.ctx.createGain(), top = this.ctx.createWaveShaper(), cv = new Float32Array(4097); half.gain.value = 0.25;
    for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 4, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }
    top.curve = cv; comp.connect(half).connect(top).connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 1.0;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.loadSamples(); this.loadVoices();
  }
  // ---------------- voices ----------------
  // Spoken lines, from neural text-to-speech clips (public/voice): each phrase, name and direction
  // recorded on its own in every voice, and a line put back together from the longest pieces that fit.
  loadVoices() {
    this.vbuf = {}; this.vq = [];
    if (!VOICE_CLIPS) return; // voice() then returns 0 and every caller times its subtitle by word count
    const base = (import.meta.env && import.meta.env.BASE_URL) || './';
    fetch(`${base}voice/manifest.json`).then((r) => r.json()).then((m) => {
      this.vman = m;
      const keys = Object.keys(m.clips); this.vmax = Math.max(...keys.map((k) => k.split(' ').length));
      const jobs = []; for (const v of m.voices) for (const k of keys) jobs.push([v, k]);
      const next = () => { const j = jobs.shift(); if (!j) return; const [v, k] = j;
        fetch(`${base}voice/${v}/${m.clips[k]}.mp3`).then((r) => r.arrayBuffer()).then((a) => this.ctx.decodeAudioData(a)).then((b) => { this.vbuf[v + '|' + k] = b; }).catch(() => {}).finally(next); };
      for (let i = 0; i < 6; i++) next();
    }).catch(() => {});
  }
  // He is down: whatever he was in the middle of saying stops, mid-word if need be.
  hush(who) {
    const mine = this.speaking && this.speaking.get(who);
    if (!mine) return;
    for (const s of mine.slice()) { s.onended = null; try { s.stop(); } catch { /* not started yet */ } }
    this.speaking.delete(who);
    if (this.voiceEnd > this.ctx.currentTime) this.voiceEnd = this.ctx.currentTime; // the net is free again
  }
  // How far a groan carries, in metres: all of it up close, less and less past a dozen, nothing beyond this. It is
  // heard from where the player stands, however near a scope makes the man look.
  // A man is hit and cries out, always in his own voice and never the same take twice running. A burst into him is one cry,
  // not five: he has to get his breath back first, and two men never cry out on the very same instant.
  // (low: a hand is over his mouth: how high it lets anything through, in Hz)
  cry(who, pos, dying = false, low = 0) {
    if (!this.ctx) return false;
    const c = this.ctx, t = c.currentTime, V = who.voiceOf || (who.voiceOf = { k: 'pain_' + 'abc'[(Math.random() * 3) | 0], rate: 0.9 + Math.random() * 0.12, last: -1, next: 0, s: null });
    const sp = this._spatial(pos), d = sp.d || 0, list = this.buf && this.buf[V.k];
    if (!list || !list.length || d > CRY) return false;
    if (!low && (dying ? t < V.next - 1.2 : t < V.next)) return false; // (killed a moment after he cried out: that was it)
    if (!low && t - (this.criedAt ?? -9) < 0.22) return false;
    let i = (Math.random() * list.length) | 0; if (i === V.last) i = (i + 1) % list.length;
    V.last = i; V.next = t + 1.9 + Math.random() * 1.6; this.criedAt = t;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), { node } = this._out(pos), g = c.createGain();
    s.buffer = list[i]; s.playbackRate.value = V.rate * (dying ? 0.93 : 1) * (0.98 + Math.random() * 0.04);
    f.type = 'lowpass'; f.frequency.value = low || Math.max(1200, 14000 - d * 300); const k = Math.max(0, d - 12) / (CRY - 12); g.gain.value = (dying ? 0.95 : 1.15) * (1 - k * k * (3 - 2 * k));
    const to = this._real(node); s.connect(f).connect(g).connect(to); s.onended = () => { g.disconnect(); to.disconnect(); }; s.start(t + 0.03 + d / SPEED_OF_SOUND);
    return true;
  }
  // The player himself, hit: a short groan through his teeth, close and low, in a voice none of the enemy has.
  groan(amount = 10) {
    const list = this.buf && this.buf.pain_me; if (!this.ctx || !list || !list.length || amount < 2) return;
    const c = this.ctx, t = c.currentTime, V = this.mine || (this.mine = { last: -1, next: 0 }); if (t < V.next) return;
    let i = (Math.random() * list.length) | 0; if (i === V.last) i = (i + 1) % list.length; V.last = i; V.next = t + 1.3 + Math.random() * 1.4;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = list[i]; s.playbackRate.value = 0.9 + Math.random() * 0.05;
    f.type = 'lowpass'; f.frequency.value = 4200; g.gain.value = 0.3 + 0.16 * Math.min(1, amount / 40); s.connect(f).connect(g).connect(this.master); s.start(t + 0.05);
  }
  // who: a callsign (always the same one of the soldier voices for the same man) or 'net' for the base's
  // control. radio: heard over the scanner, thin and crackly; otherwise shouted, from pos.
  voice(line, who, { pos = null, radio = false } = {}) {
    if (!this.ctx || !this.vman) return 0;
    const v = who === 'net' ? 'net' : 's' + ([...String(who)].reduce((a, c) => a + c.charCodeAt(0), 0) % 3);
    const words = line.toLowerCase().replace(/-/g, ' ').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
    const clips = [];
    for (let i = 0; i < words.length;) {
      let hit = null;
      for (let n = Math.min(this.vmax, words.length - i); n > 0 && !hit; n--) { const b = this.vbuf[v + '|' + words.slice(i, i + n).join(' ')]; if (b) hit = [b, n]; }
      if (hit) { clips.push(hit[0]); i += hit[1]; } else i++;
    }
    if (!clips.length) return 0;
    const c = this.ctx;
    let t = c.currentTime + (radio ? 0.18 : 0.05), out;
    if (radio) { // a handset: no bass, no top, a little grit
      if (this.voiceEnd > t) t = this.voiceEnd + 0.25; // one at a time on the net
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 420;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2900;
      const sh = c.createWaveShaper(); const cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; cv[i] = Math.tanh(x * 2.2); } sh.curve = cv;
      const g = c.createGain(); g.gain.value = 0.42;
      hp.connect(lp).connect(sh).connect(g).connect(this.master); out = hp;
      if (this.has('radio_click')) this._sample('radio_click', this.master, t - 0.12, 0.25);
    } else {
      const { gain, pan } = this._spatial(pos);
      const p = c.createStereoPanner(); p.pan.value = pan * 0.7; const g = c.createGain(); g.gain.value = Math.min(1, gain * 2.2) * 0.9;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = pos ? Math.max(1500, 9000 / (1 + (this._spatial(pos).d || 0) / 25)) : 9000;
      lp.connect(g).connect(p).connect(this.master); out = lp;
    }
    // kept by speaker, so a man who goes down stops talking there and then
    const said = (this.speaking || (this.speaking = new Map())), mine = said.get(who) || [];
    for (const b of clips) { const s = c.createBufferSource(); s.buffer = b; s.connect(out); s.start(t); t += b.duration + 0.03; mine.push(s); s.onended = () => { const i = mine.indexOf(s); if (i >= 0) mine.splice(i, 1); if (!mine.length) said.delete(who); }; }
    said.set(who, mine);
    if (radio) this.voiceEnd = t;
    return t - c.currentTime; // seconds until the line is finished
  }
  // Fetch and unpack every recording; a sound is silent until it is in. One after the other: unpacked they are twelve times the size, and all at
  // once, in the very moment BEGIN is tapped, was more than an iPhone gives a page. The land's own four, a minute long each, only come where they can be heard (scape).
  loadSamples() {
    this.buf = {}; const jobs = []; for (const k in SFX) { this.buf[k] = []; if (!k.startsWith('amb_')) for (const f of SFX[k]) jobs.push([k, f]); }
    const first = /^(tap|e_|explosion_far|step_|ar$|pistol|smg|sniper)/; jobs.sort((a, b) => first.test(b[0]) - first.test(a[0]));
    const next = () => { const j = jobs.shift(); if (j) this._fetch(j[1], this.ctx).then((b) => { this.buf[j[0]].push(b); if (BRIGHT[j[0]]) return this._bake(j[0], b); }).catch(() => {}).then(next); }; next(); next();
  }
  _fetch(f, c) { return fetchRaw(file((import.meta.env && import.meta.env.BASE_URL) || './', `sfx/${f.includes('.') ? f : f + '.mp3'}`)).then((b) => c.decodeAudioData(b.buffer)); }
  // One of the land's own, had when it is wanted and let go of when it has not been heard for a while (at 32 kHz: there is nothing above that in these recordings)
  _land(k, want, t) {
    const A = this.amb, L = A[k];
    if (want > 0.01) { if (L) { L.t = t; return L; } if (!A.busy && !(t < A.again)) { A.busy = true; const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; let c = this.ctx; try { c = new O(2, 1, 32000); } catch { /* then as it is */ }
      this._fetch(SFX[k][0], c).then((b) => { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(this.ambBus); s.start(0, Math.random() * b.duration); A[k] = { s, g, t: this.ctx.currentTime }; }).catch(() => { A.again = this.ctx.currentTime + 10; }).then(() => { A.busy = false; }); } return null; }
    if (L && t - L.t > 20) { L.s.stop(); L.s.disconnect(); L.g.disconnect(); L.s.buffer = null; delete A[k]; return null; }
    return L;
  }
  // The recon drone's rotors, wherever it is: louder close, panned to its side, higher as it speeds up.
  // level 0..1 is how fast the rotors turn; null pos: it is put away.
  setDrone(pos, level, speed = 0, inside = false) {
    if (!this.ctx || !this.has('drone_loop')) return;
    const c = this.ctx, t = c.currentTime;
    if (!this.dr) {
      if (!pos || level <= 0.02) return;
      const s = c.createBufferSource(); s.buffer = this.buf.drone_loop[0]; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 18000; f.Q.value = 0.5;
      const g = c.createGain(); g.gain.value = 0; const p = c.createStereoPanner();
      s.connect(f).connect(g).connect(p).connect(this.master); s.start();
      this.dr = { s, f, g, p };
    }
    const D = this.dr;
    let gain = 0, pan = 0, lp = 18000;
    if (pos && level > 0.02) {
      if (inside) { gain = 0.13; } // its own camera: the rotors right overhead, steady
      else { const sp = this._spatial(pos), d = sp.d || 0; gain = 0.28 / (1 + d / 7); pan = sp.pan * 0.8; lp = Math.max(1500, 18000 - d * 120); }
      gain *= Math.min(1, level);
    }
    this._to(D.g.gain, gain, t, 0.12);
    this._to(D.p.pan, pan, t, 0.08);
    this._to(D.f.frequency, lp, t, 0.2);
    this._to(D.s.playbackRate, 0.55 + 0.45 * Math.min(1, level) + Math.min(0.25, speed / 60), t, 0.15);
    if (!pos && level <= 0.02 && D.g.gain.value < 0.002) { D.s.stop(); this.dr = null; }
  }
  droneUp(pos) { if (this.ctx) { const { node } = this._out(pos); this._sample('drone_up', node, this.ctx.currentTime, 0.24, { vary: 0.03 }); } }
  has(k) { return !!(this.buf && this.buf[k] && this.buf[k].length); }
  // A parameter on its way to v. Asked every frame, so it is only passed on when v has really changed.
  _to(p, v, t, k) { const o = p._to; if (o !== undefined && Math.abs(v - o) <= Math.abs(o) * 0.01) return; p._to = v; p.setTargetAtTime(v, t, k); }
  // Crisp, not boomy: the low-mid body that reads as a big room cut back, the crack and the air lifted.
  _crisp(c, node, k) {
    for (const [type, freq, gain, q] of [['highpass', 90, 0, 0.7], ['lowshelf', 260, -5 * k, 0.7], ['peaking', 2800, 3 * k, 0.9], ['highshelf', 5200, 7 * k, 0.7]]) {
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.gain.value = gain; f.Q.value = q; node.connect(f); node = f;
    }
    return node;
  }
  // The same, worked into a copy of the recording once, so it costs nothing when a dozen men are shooting.
  _bake(k, b) {
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!O) return;
    const c = new O(b.numberOfChannels, b.length, b.sampleRate), s = c.createBufferSource(); s.buffer = b;
    this._crisp(c, s, BRIGHT[k]).connect(c.destination); s.start();
    return c.startRendering().then((n) => (this.buf[k + '~'] || (this.buf[k + '~'] = [])).push(n)).catch(() => {});
  }
  // Room for one more sound of this loudness? When all the voices are taken, the one that can least be heard by now is faded out
  // for it; if that is the new one itself, it is not played. The player's own are never turned away.
  _room(loud, t) {
    const V = this.live || (this.live = new Set()); if (V.size < VOICES) return true;
    let w = null, least = Infinity;
    for (const v of V) { const l = v.loud * Math.exp(-Math.max(0, t - v.t) / v.fade); if (l < least) { least = l; w = v; } }
    if (least >= loud) return false;
    const now = this.ctx.currentTime, g = w.g.gain; V.delete(w);
    if (w.t > now) w.g.disconnect(); // (not begun yet)
    else { g.cancelScheduledValues(now); g.setTargetAtTime(0, now, 0.006); }
    try { w.s.stop(now + 0.04); } catch { /* over already */ }
    return true;
  }
  // Play a recording into `out` (a place from _out, or a node) at time t; rate varies it a little so repeats do not sound looped.
  // lp: a low-pass for distance or a suppressor; dur: cut it short with a quick fade.
  _sample(k, out, t, vol = 1, { rate = 1, vary = 0.04, lp = 0, dur = 0, bright = 0 } = {}) {
    if (!this.has(k)) return false;
    const c = this.ctx, now = c.currentTime, place = out.place, own = place ? out.own : out === this.master;
    if (LOUD.has(k)) {
      this.loudAt = now;
      if (!own) { // guns all round: each a little lower the more there are, so together they do not flatten everything else
        this.din = (this.din || 0) * Math.exp(-(now - (this.dinAt ?? now)) / 0.25); this.dinAt = now;
        vol /= Math.sqrt(1 + this.din * 0.3); this.din += place ? out.g : 1;
      }
    }
    if (place) vol *= out.g;
    if (!own && vol < 0.004) return true; // nobody would hear it
    const loud = own ? 1000 + vol : vol; if (!this._room(loud, t)) return true;
    const crisp = bright && this.has(k + '~'), list = this.buf[crisp ? k + '~' : k], s = c.createBufferSource(), g = c.createGain();
    s.buffer = list[(Math.random() * list.length) | 0];
    s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
    g.gain.value = vol;
    let node = s;
    if (lp && lp < 16000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.5; node.connect(f); node = f; }
    if (bright && !crisp) node = this._crisp(c, node, bright);
    node.connect(g); let last = g;
    if (place) { if (Math.abs(out.p) > 0.02) { last = c.createStereoPanner(); last.pan.value = out.p; g.connect(last); } last.connect(this.master); } else g.connect(out);
    const v = { s, g, t, loud, fade: (dur || s.buffer.duration) * 0.3 }; this.live.add(v);
    s.onended = () => { this.live.delete(v); s.disconnect(); g.disconnect(); last.disconnect(); }; // taken apart at once, not left for the browser to sweep up mid-fight
    if (dur) { g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.001 * Math.min(1, vol), t + dur); s.start(t); s.stop(t + dur + 0.02); }
    else s.start(t);
    return true;
  }
  // Motorbike engine: a pair of detuned oscillators whose pitch follows the speed.
  _engineInit() {
    const c = this.ctx;
    this.engGain = c.createGain(); this.engGain.gain.value = 0;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 2;
    this.engLp = lp;
    this.engA = c.createOscillator(); this.engA.type = 'sawtooth'; this.engA.frequency.value = 40;
    this.engB = c.createOscillator(); this.engB.type = 'square'; this.engB.frequency.value = 20.5;
    const gb = c.createGain(); gb.gain.value = 0.5;
    this.engA.connect(lp); this.engB.connect(gb).connect(lp);
    lp.connect(this.engGain).connect(this.master);
    this.engA.start(); this.engB.start();
  }
  setEngine(speedFrac, throttle = 0, kind = null) {
    if (this.ctx && (kind === 'boat' || this.outboard)) this.boatEngine(kind === 'boat', speedFrac, throttle);
    if (kind === 'boat') { if (this.moto) this.motoEngine(false, 0, 0); if (this.truck) this.truckEngine(false, 0, 0); return; }
    if (this.ctx && (kind === 'car' || this.truck)) this.truckEngine(kind === 'car', speedFrac, throttle);
    if (this.ctx && (kind === 'bike' || this.moto)) return this.motoEngine(kind === 'bike', speedFrac, throttle);
    if (kind === 'car') return;
    if (!this.ctx || !SYNTH) return;
    if (!this.engGain) { if (speedFrac <= 0 && !throttle) return; this._engineInit(); }
    const t = this.ctx.currentTime, on = speedFrac > 0 || throttle > 0;
    const f = 38 + speedFrac * 85 + throttle * 10;
    this._to(this.engA.frequency, f, t, 0.08);
    this._to(this.engB.frequency, f * 0.505, t, 0.08);
    this._to(this.engLp.frequency, 500 + speedFrac * 900 + throttle * 400, t, 0.1);
    this._to(this.engGain.gain, on ? 0.07 + throttle * 0.05 : 0, t, on ? 0.1 : 0.25);
  }
  // a supersonic round going past: a sharp crack, then the hiss of its wake
  crack(p, k) {
    if (!this.ctx || !SYNTH) return;
    const t = this.ctx.currentTime, { pan } = this._spatial(p), out = this.ctx.createStereoPanner(); out.pan.value = pan * 0.8; out.connect(this.master);
    this._noise(out, t, 0.035, 3600, 0.7, 0.55 + 0.6 * k, 'highpass');
    this._noise(out, t + 0.004, 0.06, 2200, 1.4, 0.35 + 0.4 * k);
    this._noise(out, t + 0.01, 0.22, 900, 0.9, 0.08 + 0.12 * k);
  }
  // a missile off the rail: a roar that tails away
  launch(p) {
    if (!this.ctx) return;
    const { node } = this._out(p), t = this.ctx.currentTime;
    this._noise(node, t, 2.6, 500, 0.5, 2.2); this._noise(node, t, 0.5, 1600, 0.6, 1.2);
  }
  // flares popping out of their dispensers
  flare(p) { if (!this.ctx) return; const t = this.ctx.currentTime; for (let i = 0; i < 2; i++) this._noise(this.master, t + i * 0.09, 0.12, 1800, 1, 0.35); }
  // the cockpit warning: 1 painted by radar, 2 a missile in the air
  // The cockpit's radar warning receiver: an electronic tone, as the real one is. 1 locking on, 2 locked, 3 missile.
  warnTone(k) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, f = k === 3 ? 1600 : k === 2 ? 1250 : 950, d = k === 3 ? 0.06 : k === 2 ? 0.1 : 0.14;
    const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = 'square'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 3200;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.005); g.gain.setValueAtTime(0.05, t + d); g.gain.linearRampToValueAtTime(0, t + d + 0.01);
    o.connect(lp).connect(g).connect(this.master); o.start(t); o.stop(t + d + 0.03);
  }
  // a round into sheet metal
  glass(p, vol = 0.8) { if (!this.ctx) return; const { node } = this._out(p); this._sample('glass', node, this.ctx.currentTime, vol, { vary: 0.1 }); } // a lamp shot out
  metal(p, vol = 0.9) { if (!this.ctx) return; const { node } = this._out(p); this._sample('hit_metal', node, this.ctx.currentTime, vol, { vary: 0.12 }); }
  // a round into water: a sharp slap, then the spray falling back
  splash(p, k = 1) {
    if (!this.ctx) return;
    const sp = this._spatial(p); if (sp.gain < 0.06) return;
    const { node } = this._out(p), t = this.ctx.currentTime, v = (0.4 + Math.random() * 0.15) * k;
    this._noise(node, t, 0.05, 2600, 1.4, v); this._noise(node, t + 0.03, 0.35, 1500, 0.8, v * 0.35); this._tone(node, t, 0.08, 420, 160, v * 0.3, 'sine');
  }
  // a wading step or a stroke: a soft wet slosh, no sharp crack of a splash
  wade(pos) {
    if (!this.ctx) return;
    const { node, gain } = this._out(pos); if (gain < 0.1) return;
    const t = this.ctx.currentTime, v = (pos ? 0.2 : 0.07) * (0.8 + Math.random() * 0.4);
    this._noise(node, t, 0.28, 900 + Math.random() * 500, 0.7, v); this._noise(node, t + 0.05, 0.2, 2200, 1, v * 0.35);
  }
  // rain: a steady hiss with a patter in it
  setRain(k) {
    if (!this.ctx || !SYNTH || (!this.rainN && k <= 0)) return;
    const c = this.ctx, t = c.currentTime;
    if (!this.rainN) {
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start();
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500;
      const gn = c.createGain(); gn.gain.value = 0; s.connect(hp).connect(lp).connect(gn).connect(this.master); this.rainN = gn;
    }
    this._to(this.rainN.gain, 0.16 * k, t, 1.5);
  }
  // the canopy cracking open
  chute() { if (!this.ctx) return; const t = this.ctx.currentTime; this._noise(this.master, t, 0.35, 900, 1.2, 0.5); this._noise(this.master, t + 0.08, 0.5, 300, 1, 0.45); }
  // air rushing past in free fall (0..1)
  setWind(k) {
    if (!this.ctx || !SYNTH) return;
    const c = this.ctx, t = c.currentTime;
    if (!this.wind) {
      if (k <= 0) return;
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start();
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.6; const gn = c.createGain(); gn.gain.value = 0;
      s.connect(f).connect(gn).connect(this.master); this.wind = { f, gn };
    }
    this._to(this.wind.f.frequency, 500 + 1400 * k, t, 0.2);
    this._to(this.wind.gn.gain, 0.5 * k, t, 0.15);
  }
  // A helicopter: the blade slap of the main rotor, the turbine's whine and the rush of air.
  // pos null: we are in it.
  // The Huey, from a recording: the rotor's beat speeds up as it spools, heavier under load, and carries a
  // long way; from inside it is everywhere at once.
  heliRec(pos, rpm, load, vol = 1) {
    const c = this.ctx, t = c.currentTime;
    if (!this.hr) {
      if (rpm <= 0) return;
      const s = c.createBufferSource(); s.buffer = this.buf.heli_loop[0]; s.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 8000;
      const g = c.createGain(); g.gain.value = 0; const pan = c.createStereoPanner();
      s.connect(lp).connect(g).connect(pan).connect(this.master); s.start(t, Math.random() * 7);
      this.hr = { s, lp, g, pan };
    }
    const h = this.hr, sp = pos ? this._spatial(pos) : null, far = sp ? 1 / (1 + sp.d / 70) : 1;
    this._to(h.s.playbackRate, Math.max(0.3, 0.55 + 0.45 * rpm + load * 0.04), t, 0.4);
    this._to(h.lp.frequency, sp ? Math.max(600, 9000 * far) : 5200 + load * 2000, t, 0.3);
    this._to(h.g.gain, rpm > 0 ? (sp ? far * 1.1 : 0.42 + load * 0.08) * vol * Math.min(1, rpm * 1.4) : 0, t, 0.3);
    this._to(h.pan.pan, sp ? sp.pan * 0.7 : 0, t, 0.1);
    if (rpm <= 0 && this.hr) { const o = this.hr; this.hr = null; o.s.stop(t + 1.5); }
  }
  // The door gun: the roar while the trigger is held, the whir of the barrels running down after.
  setMinigun(on) {
    if (!this.ctx || !this.has('minigun_loop')) return;
    const c = this.ctx, t = c.currentTime;
    if (on && !this.mg) {
      const s = c.createBufferSource(); s.buffer = this.buf.minigun_loop[0]; s.loop = true;
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.85, t + 0.06);
      s.connect(g).connect(this.master); s.start(t, Math.random() * 4); this.mg = { s, g };
    } else if (!on && this.mg) {
      const m = this.mg; this.mg = null;
      this._to(m.g.gain, 0, t, 0.025); m.s.stop(t + 0.3);
      this._sample('minigun_stop', this.master, t, 0.7, { vary: 0.03 });
    }
  }
  // An enemy door gun, out there: the same recording, placed where the helicopter is, dulled and quieter
  // with distance; it spins down when the burst ends. One per helicopter (key).
  setMinigunAt(key, pos) {
    if (!this.ctx || !this.has('minigun_loop')) return;
    const c = this.ctx, t = c.currentTime, all = this.emg || (this.emg = new Map());
    let m = all.get(key);
    if (pos && !m) {
      const s = c.createBufferSource(); s.buffer = this.buf.minigun_loop[0]; s.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; const g = c.createGain(); g.gain.value = 0; const pan = c.createStereoPanner();
      s.connect(lp).connect(g).connect(pan).connect(this.master); s.start(t, Math.random() * 4);
      m = { s, lp, g, pan, pos: { x: 0, y: 0, z: 0 } }; all.set(key, m);
    }
    if (!m) return;
    if (pos) {
      m.pos.x = pos.x; m.pos.y = pos.y; m.pos.z = pos.z;
      const sp = this._spatial(pos), far = 1 / (1 + sp.d / 90);
      this._to(m.g.gain, Math.min(0.9, far * 1.6), t, 0.03); this._to(m.lp.frequency, Math.max(700, 9000 * far), t, 0.1); this._to(m.pan.pan, sp.pan * 0.7, t, 0.05);
    } else {
      all.delete(key); this._to(m.g.gain, 0, t, 0.025); m.s.stop(t + 0.3);
      const sp = this._spatial(m.pos), far = 1 / (1 + sp.d / 90), out = { place: true, g: 1, p: sp.pan * 0.7 };
      this._sample('minigun_stop', out, t, 0.7 * far, { vary: 0.03 });
    }
  }
  setHeli(pos, rpm, load, vol = 1) {
    if (this.ctx && this.has('heli_loop')) return this.heliRec(pos, rpm, load, vol);
    if (!this.ctx || !SYNTH) return;
    const c = this.ctx, t = c.currentTime;
    if (!this.hl) {
      if (rpm <= 0) return;
      const src = () => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(); return s; };
      const out = c.createGain(); out.gain.value = 0; const pan = c.createStereoPanner(); out.connect(pan).connect(this.master);
      const bp = c.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 220; bp.Q.value = 0.8;
      const slap = c.createGain(); slap.gain.value = 0.2; src().connect(bp).connect(slap).connect(out);
      const lfo = c.createOscillator(); lfo.type = 'sawtooth'; lfo.frequency.value = 0; const depth = c.createGain(); depth.gain.value = 0.8; lfo.connect(depth).connect(slap.gain); lfo.start();
      const thump = c.createOscillator(); thump.type = 'sine'; thump.frequency.value = 40; const tg = c.createGain(); tg.gain.value = 0.0; thump.connect(tg).connect(out); thump.start();
      const whine = c.createOscillator(); whine.type = 'triangle'; const wg = c.createGain(); wg.gain.value = 0; whine.connect(wg).connect(out); whine.start();
      const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1800; hp.Q.value = 0.5; const ag = c.createGain(); ag.gain.value = 0; src().connect(hp).connect(ag).connect(out);
      this.hl = { out, pan, lfo, depth, tg, whine, wg, ag, bp };
    }
    const h = this.hl, { gain, pan } = pos ? this._spatial(pos) : { gain: 1, pan: 0 };
    const far = pos ? 1 / (1 + this._spatial(pos).d / 60) : 1; // a rotor carries much further than a footstep
    this._to(h.lfo.frequency, Math.max(0.01, 11.5 * rpm), t, 0.3); // blade passes a second
    this._to(h.depth.gain, 0.75 + load * 0.25, t, 0.3);
    this._to(h.tg.gain, 0.12 * rpm, t, 0.3);
    this._to(h.whine.frequency, 380 + 1500 * rpm, t, 0.4); this._to(h.wg.gain, 0.025 * rpm, t, 0.3);
    this._to(h.ag.gain, 0.07 * rpm * (0.6 + load * 0.6), t, 0.3);
    this._to(h.bp.frequency, 160 + 160 * rpm + load * 120, t, 0.3);
    this._to(h.out.gain, rpm > 0 ? (pos ? far * 1.3 : 0.75) * Math.min(1, rpm * 1.5) : 0, t, 0.25);
    this._to(h.pan.pan, pan * 0.7, t, 0.1);
    void gain;
  }
  // The nearest vehicle on the road: a diesel growl that carries, panned to where it is.
  setConvoy(pos, speedFrac, heavy) {
    if (!this.ctx || !SYNTH) return;
    const c = this.ctx, t = c.currentTime;
    if (!this.cvGain) {
      if (!pos) return;
      this.cvGain = c.createGain(); this.cvGain.gain.value = 0;
      this.cvPan = c.createStereoPanner();
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 1.5; this.cvLp = lp;
      this.cvA = c.createOscillator(); this.cvA.type = 'sawtooth'; this.cvA.frequency.value = 32;
      this.cvB = c.createOscillator(); this.cvB.type = 'square'; this.cvB.frequency.value = 16.3;
      const gb = c.createGain(); gb.gain.value = 0.6;
      this.cvA.connect(lp); this.cvB.connect(gb).connect(lp);
      lp.connect(this.cvGain).connect(this.cvPan).connect(this.master);
      this.cvA.start(); this.cvB.start();
    }
    const s = pos ? this._spatial(pos) : { gain: 0, pan: 0 }, base = heavy ? 26 : 34;
    this._to(this.cvA.frequency, base + speedFrac * 40, t, 0.2);
    this._to(this.cvB.frequency, (base + speedFrac * 40) * 0.502, t, 0.2);
    this._to(this.cvLp.frequency, 260 + speedFrac * 420, t, 0.2);
    this._to(this.cvPan.pan, s.pan * 0.8, t, 0.1);
    this._to(this.cvGain.gain, pos ? 0.16 * s.gain * s.gain * (0.5 + speedFrac * 0.5) : 0, t, 0.3);
  }
  // The motorbike's engine, from a recording: idling when it stands, the pitch climbing with road speed and
  // the throttle, louder on the gas; off when the rider gets off.
  motoEngine(on, speedFrac, throttle) {
    if (!this.has('moto_loop')) return;
    const c = this.ctx, t = c.currentTime;
    if (!this.moto) {
      if (!on) return;
      const s = c.createBufferSource(); s.buffer = this.buf.moto_loop[0]; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3000; f.Q.value = 0.6;
      const g = c.createGain(); g.gain.value = 0;
      s.connect(f).connect(g).connect(this.master); s.start();
      this.moto = { s, f, g };
    }
    const M = this.moto, k = Math.min(1.2, speedFrac);
    this._to(M.s.playbackRate, 0.5 + k * 0.85 + throttle * 0.12, t, throttle ? 0.12 : 0.25);
    this._to(M.f.frequency, 1800 + k * 5000 + throttle * 3000, t, 0.15);
    this._to(M.g.gain, on ? 0.16 + k * 0.1 + throttle * 0.12 : 0, t, on ? 0.12 : 0.35);
    if (!on) { const m = M; this.moto = null; m.s.stop(t + 1.5); }
  }
  // The 4x4's diesel: the idle recording at a standstill, crossfading into the driving one as it gets going.
  truckEngine(on, speedFrac, throttle) {
    if (!this.has('truck_idle') || !this.has('truck_drive')) return;
    const c = this.ctx, t = c.currentTime;
    if (!this.truck) {
      if (!on) return;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2500; f.connect(this.master);
      const loop = (name) => { const s = c.createBufferSource(); s.buffer = this.buf[name][0]; s.loop = true; const g = c.createGain(); g.gain.value = 0; s.connect(g).connect(f); s.start(t, Math.random() * 6); return { s, g }; };
      this.truck = { f, idle: loop('truck_idle'), drive: loop('truck_drive') };
    }
    const T = this.truck, k = Math.min(1.2, speedFrac), mix = Math.min(1, k * 2.2 + throttle * 0.35);
    this._to(T.idle.s.playbackRate, 0.95 + throttle * 0.12, t, 0.3);
    this._to(T.drive.s.playbackRate, 0.8 + k * 0.35 + throttle * 0.06, t, 0.4);
    this._to(T.f.frequency, 1600 + k * 2500 + throttle * 1200, t, 0.2);
    this._to(T.idle.g.gain, on ? 0.3 * (1 - mix) : 0, t, on ? 0.25 : 0.4);
    this._to(T.drive.g.gain, on ? (0.22 + throttle * 0.08) * mix : 0, t, on ? 0.25 : 0.4);
    if (!on) { this.truck = null; T.idle.s.stop(t + 2); T.drive.s.stop(t + 2); }
  }
  // The assault boat's outboard: a burble at the stern while it lies still, the steady howl of it under way, and over both
  // the water rushing past, which goes by the speed alone and so is still there when the gas is let go.
  // The outboard of a patrol boat somewhere out there: muffled by the distance, and from where it is.
  patrolBoat(pos, k) {
    if (!this.ctx || !this.has('boat_run')) return;
    const c = this.ctx, t = c.currentTime; let B = this.offshore;
    if (!B) {
      if (!pos) return;
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.buf.boat_run[0]; s.loop = true; f.type = 'lowpass'; g.gain.value = 0; s.connect(f).connect(g).connect(p).connect(this.master); s.start(t, Math.random() * 5); B = this.offshore = { s, f, g, p };
    }
    if (!pos) { this._to(B.g.gain, 0, t, 0.5); if (!B.off) B.off = t; else if (t - B.off > 4) { B.s.stop(); this.offshore = null; } return; }
    B.off = 0; const sp = this._spatial(pos), d = sp.d ?? 99;
    this._to(B.g.gain, (0.12 + 0.4 * k) * sp.gain * 1.6, t, 0.25); this._to(B.p.pan, sp.pan * 0.8, t, 0.15); this._to(B.f.frequency, 500 + 4500 / (1 + d / 40), t, 0.25); this._to(B.s.playbackRate, 0.5 + 0.45 * k, t, 0.3);
  }
  // The crusher at the mine: a big diesel labouring, from where it stands. k: how fast it is turning
  mill(pos, k) {
    if (!this.ctx || !this.has('truck_drive')) return; const c = this.ctx, t = c.currentTime; let B = this.crush;
    if (!B) { if (!pos) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.buf.truck_drive[0]; s.loop = true; f.type = 'lowpass'; g.gain.value = 0; s.connect(f).connect(g).connect(p).connect(this.master); s.start(t, Math.random() * 5); B = this.crush = { s, f, g, p, off: 0 }; }
    if (!pos) { this._to(B.g.gain, 0, t, 0.5); if (!B.off) B.off = t; else if (t - B.off > 4) { B.s.stop(); this.crush = null; } return; }
    B.off = 0; const sp = this._spatial(pos), d = sp.d ?? 99; this._to(B.g.gain, 0.75 * sp.gain * k, t, 0.25); this._to(B.p.pan, sp.pan * 0.7, t, 0.15); this._to(B.f.frequency, 350 + 2200 / (1 + d / 25), t, 0.25); this._to(B.s.playbackRate, 0.2 + 0.38 * k, t, 0.3);
  }
  // The Shrike's engines, all through her: vol how loud, cut how much of it comes through her plating (warship.js says), pos where from
  shipEngine(vol, cut, pos) {
    if (!this.ctx || !this.has('ship_engine')) return; const c = this.ctx, t = c.currentTime; let B = this.vessel;
    if (!B) { if (!vol) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.buf.ship_engine[0]; s.loop = true; f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = cut; g.gain.value = 0; s.connect(f).connect(g).connect(p).connect(this.master); s.start(t, Math.random() * 8); B = this.vessel = { s, f, g, p, off: 0 }; }
    if (!vol) { this._to(B.g.gain, 0, t, 0.4); if (!B.off) B.off = t; else if (t - B.off > 4) { B.s.stop(); this.vessel = null; } return; }
    B.off = 0; this._to(B.g.gain, vol, t, 0.3); this._to(B.f.frequency, cut, t, 0.25); this._to(B.p.pan, this._spatial(pos).pan * 0.45, t, 0.2);
  }
  // A small diesel ticking over somewhere near, a pump's or a light cart's: heard thirty metres off, no further
  chug(pos) {
    if (!this.ctx || !this.has('truck_idle')) return; const c = this.ctx, t = c.currentTime; let B = this.small;
    if (!B) { if (!pos) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.buf.truck_idle[0]; s.loop = true; s.playbackRate.value = 1.32; f.type = 'lowpass'; g.gain.value = 0; s.connect(f).connect(g).connect(p).connect(this.master); s.start(t, Math.random() * 4); B = this.small = { s, f, g, p, off: 0 }; }
    if (!pos) { this._to(B.g.gain, 0, t, 0.4); if (!B.off) B.off = t; else if (t - B.off > 3) { B.s.stop(); this.small = null; } return; }
    B.off = 0; const sp = this._spatial(pos), d = sp.d ?? 99; this._to(B.g.gain, 0.42 * sp.gain * Math.max(0, 1 - d / 32), t, 0.25); this._to(B.p.pan, sp.pan * 0.7, t, 0.15); this._to(B.f.frequency, 500 + 2600 / (1 + d / 12), t, 0.25);
  }
  boatEngine(on, speedFrac, gas) {
    if (!this.has('boat_idle') || !this.has('boat_run') || !this.has('boat_wash')) return;
    const c = this.ctx, t = c.currentTime;
    if (!this.outboard) {
      if (!on) return;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; f.connect(this.master);
      const loop = (name, to) => { const s = c.createBufferSource(); s.buffer = this.buf[name][0]; s.loop = true; const g = c.createGain(); g.gain.value = 0; s.connect(g).connect(to); s.start(t, Math.random() * 6); return { s, g }; };
      this.outboard = { f, idle: loop('boat_idle', f), run: loop('boat_run', f), wash: loop('boat_wash', this.master) };
    }
    const B = this.outboard, k = Math.min(1, speedFrac), rev = Math.min(1, gas * 0.45 + k * 0.6), mix = Math.min(1, rev * 1.7), off = on ? 0.15 : 0.4;
    this._to(B.idle.s.playbackRate, 0.8 + rev * 0.5, t, 0.25); this._to(B.run.s.playbackRate, 0.55 + rev * 0.5, t, 0.3);
    this._to(B.f.frequency, 1400 + rev * 5000, t, 0.2);
    this._to(B.idle.g.gain, on ? 0.34 * (1 - mix * 0.75) : 0, t, off);
    this._to(B.run.g.gain, on ? (0.2 + gas * 0.12) * mix : 0, t, off);
    this._to(B.wash.g.gain, on ? 0.34 * k * k : 0, t, off); this._to(B.wash.s.playbackRate, 0.85 + k * 0.3, t, 0.3);
    if (!on) { this.outboard = null; for (const l of [B.idle, B.run, B.wash]) l.s.stop(t + 2.5); }
  }
  bikeSpawn(mount = false, car = false) {
    if (!this.ctx || car) return; // the truck's engine is simply already running
    if (mount && this._sample('moto_rev', this.master, this.ctx.currentTime, 0.4, { vary: 0.03 })) return; // kicked over and blipped
    const t = this.ctx.currentTime;
    if (!mount) this._noise(this.master, t, 0.35, 900, 0.8, 0.25);
    // starter crank and a quick rev
    this._tone(this.master, t + 0.05, 0.25, 30, 60, 0.18, 'sawtooth');
    this._tone(this.master, t + 0.3, 0.45, 55, 120, 0.14, 'sawtooth');
  }
  bump(pos, impact) {
    if (!this.ctx) return;
    const o = this._out(pos), t = this.ctx.currentTime, v = Math.min(1, impact / 20);
    this._noise(o.node, t, 0.25, 160, 0.8, 0.5 * v);
    this._tone(o.node, t, 0.2, 90, 40, 0.3 * v);
  }

  setListener(pos, yaw) {
    this.listener.x = pos.x; this.listener.y = pos.y; this.listener.z = pos.z; this.listener.yaw = yaw;
    if (this.alarms) for (const a of this.alarms) this._alarmMix(a);
  }
  _spatial(pos) {
    if (!pos) return { gain: 1, pan: 0 };
    const L = this.listener, dx = pos.x - L.x, dz = pos.z - L.z, dy = pos.y - L.y;
    let d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const w = this.game && this.game.world, off = w && w.walled && w.walled(pos, L); if (off) d = d * 2.3 + 6; // (through the roof of the bunker: as from much further off, and fainter)
    const gain = (off ? 0.5 : 1) / (1 + d / 18);
    const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
    const pan = d > 0.1 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / d)) : 0;
    return { gain: d > 260 ? 0 : gain, pan, d };
  }
  _alarmMix(a, now) {
    const L = this.listener, d = Math.hypot(a.at.x - L.x, a.at.y - L.y, a.at.z - L.z), t = this.ctx.currentTime;
    const w = this.game && this.game.world, off = w && w.walled && w.walled(a.at, L), gain = (off ? 0.4 : 1) * 0.28 / (1 + d / 120), cut = off ? 620 : Math.max(900, 9000 / (1 + d / 90)); // (down in the bunker: a dull wail through the concrete)
    const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw), pan = d > 1 ? Math.max(-1, Math.min(1, ((a.at.x - L.x) * rx + (a.at.z - L.z) * rz) / d)) * 0.7 : 0;
    if (now) { a.g.gain.value = gain; a.f.frequency.value = cut; a.p.pan.value = pan; return; }
    this._to(a.g.gain, gain, t, 0.15); this._to(a.f.frequency, cut, t, 0.15); this._to(a.p.pan, pan, t, 0.15);
  }
  // Where a sound comes from: how loud and how far to the side. Only numbers; _sample makes what it needs of them, _real a node.
  _out(pos) { const { gain, pan } = this._spatial(pos); return { node: { place: true, g: gain, p: pan * 0.8, own: !pos }, gain }; }
  _real(o) {
    if (!o.place) return o;
    if (!o.n) { const g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); g.gain.value = o.g; p.pan.value = o.p; g.connect(p).connect(this.master); o.n = g; }
    return o.n;
  }
  // Synthesised sound is switched off: only the recordings in public/sfx play. These two are kept
  // as silent stubs so every caller still works.
  _noise(out, t, dur, freq, q, vol, type = 'bandpass') {
    if (!SYNTH) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this._real(out));
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  _tone(out, t, dur, f0, f1, vol, type = 'sine') {
    if (!SYNTH) return;
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this._real(out)); o.start(t); o.stop(t + dur + 0.02);
  }

  // A round striking something: a dull thud in earth, a knock in wood, a sharp smack on stone and metal.
  impact(pos, kind) {
    if (!this.ctx) return;
    const sp = this._spatial(pos); if (sp.gain < 0.06) return;
    const { node } = this._out(pos), t = this.ctx.currentTime, v = 0.35 + Math.random() * 0.15;
    if (kind === 'ground') { this._noise(node, t, 0.07, 700, 0.7, v); this._tone(node, t, 0.06, 120, 60, v * 0.4, 'sine'); }
    else if (kind === 'tree') { this._noise(node, t, 0.05, 1100, 1.5, v); this._tone(node, t, 0.05, 260, 140, v * 0.5, 'triangle'); }
    else { this._noise(node, t, 0.04, 3200, 1.2, v * 1.1); this._noise(node, t + 0.01, 0.12, 1800, 4, v * 0.25); }
  }
  // His head goes under, or comes up: everything is far off and muffled down there.
  submerge(on) { this.sunk = on; if (this.ctx && this.dull) { this._to(this.dull.frequency, on ? 520 : 20000, this.ctx.currentTime + (on ? 0.12 : 0), on ? 0.06 : 0.03); this._applyGain(); } }
  // One breath from the tank, in or out: his own (no place), or another diver's, faint through the water. Says how long it takes.
  dive(out, pos = null, rate = 1) {
    const k = out ? 'dive_out' : 'dive_in'; if (!this.ctx || !this.has(k)) return (out ? 1.9 : 1.15) / rate;
    const L = this.buf[k], last = this.breaths || (this.breaths = {}), id = k + !!pos; let i; do i = (Math.random() * L.length) | 0; while (i === last[id] && L.length > 1); last[id] = i;
    const c = this.ctx, t = c.currentTime, r = rate * (0.97 + Math.random() * 0.06), len = L[i].duration / r, at = pos && this._out(pos); if (at && at.gain < 0.05) return len;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = L[i]; s.playbackRate.value = r; g.gain.value = (out ? 0.032 : 0.028) * (0.88 + Math.random() * 0.2) * (pos ? 0.6 : 1); s.connect(g).connect(pos ? this._real(at.node) : this.mask);
    s.onended = () => { s.disconnect(); g.disconnect(); if (at) at.node.n.disconnect(); }; s.start(t); return len;
  }
  // Concussed by a blast: the top end goes, then slowly comes back, with a ring in the ears.
  concuss(k) {
    if (!this.ctx || !this.deaf) return;
    const t = this.ctx.currentTime, f = this.deaf.frequency;
    f.cancelScheduledValues(t); f.setValueAtTime(Math.max(250, 20000 * (1 - k)), t); f.setTargetAtTime(20000, t + 0.6 + k * 2.5, 1.2 + k * 1.5);
    if (!SYNTH) return; // the ringing in the ears is a synthesised tone
    const o = this.ctx.createOscillator(), gn = this.ctx.createGain(); o.frequency.value = 3800 + Math.random() * 600;
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.04 * k, t + 0.05); gn.gain.exponentialRampToValueAtTime(0.0001, t + 1.5 + k * 3.5);
    o.connect(gn).connect(this.ctx.destination); o.start(t); o.stop(t + 5.2);
  }
  shot(pos, isPlayer, id = 'ar', suppressed = false, friend = false) {
    if (!this.ctx) return;
    if (!isPlayer && this._spatial(pos).gain < 0.065) return; // too far off to hear
    const { node, gain, d = 0 } = { ...this._out(isPlayer ? null : pos), d: isPlayer ? 0 : this._spatial(pos).d };
    const t = this.ctx.currentTime;
    const far = !isPlayer && gain < 0.25;
    // the recording: their rifles are AKs; the report arrives at the speed of sound and loses its top with distance
    // the pistol has no recording of its own: the 9 mm SMG's, a touch higher
    const key = id === 'pistol' ? (this.has('pistol') ? 'pistol' : 'smg') : id, distant = !isPlayer && d > 70;
    const rate = id === 'pistol' && !this.has('pistol') ? 1.08 : 1; // (the SMG's, pitched up, if the M9's own is missing)
    const delay = isPlayer ? 0 : Math.min(2.4, d / SPEED_OF_SOUND); // at long range the round is there well before the bang
    if (id === 'hmg' && this.has('e_rifle')) { // the heavy machine gun on the roof: a big rifle's report, deeper and cut short
      this._sample('e_rifle', node, t, 1.5, { rate: 0.74, vary: 0.02, lp: 9000, dur: 0.6 }); return;
    }
    if (id.startsWith('e_') && this.has(id)) { // an enemy's gun, unsilenced: the crack close by, more and more only the boom of it with distance
      const big = { e_ak: 1.1, e_car: 1, e_smgx: 0.85, e_rifle: 1.35 }[id];
      this._sample(id, node, t + delay, 3.6 * big, { lp: Math.max(900, 19000 * Math.exp(-d / 95)), vary: 0.025, bright: d < 60 ? BRIGHT[id] : 0 });
      if (d < 90) { this._tone(node, t + delay, 0.14, 105, 36, 0.75 * big * (1 - d / 120), 'sine'); if (d < 35) this._noise(node, t + delay, 0.022, 4800, 0.8, 0.5 * big, 'highpass'); }
      return;
    }
    if (id.startsWith('e_')) id = id === 'e_smgx' ? 'smg' : id === 'e_rifle' ? 'sniper' : 'ar'; // (not loaded yet)
    if (isPlayer && suppressed && this.has(key)) { this._sample(key, node, t, this.sunk ? 1.9 : 0.9, { vary: 0.012 }); return; } // (under water: a thump) his own: recorded through a suppressor, so just as they are
    if (friend && this.has(key)) { this._sample(key, node, t, 1.1, { vary: 0.012, lp: Math.max(3000, 16000 - d * 120) }); return; } // and so is his teammate's
    if (this.has(key)) {
      const lp = isPlayer ? 0 : Math.max(1400, 17000 - d * 55);
      // The player's own guns are real recordings (see SFX): played as recorded, every shot the same gun,
      // no pitch wobble and no added echo, the room's tail cut short. Others' vary a touch, so a squad
      // firing together doesn't sound like one copied gun.
      // (nearby, others' tails are cut short too: a bark, not a hall; far off the longer rolling report stays)
      const vary = isPlayer ? 0 : 0.015, tail = isPlayer ? ({ ar: 0.42, smg: 0.34, pistol: 0.38, sniper: 0.6 })[id] || 0 : Math.min(1.4, (({ ar: 0.45, smg: 0.36, pistol: 0.4, sniper: 0.7 })[id] || 0.5) + d / 250);
      if (suppressed) {
        // a real suppressor takes the edge off, not the volume: still a hard, hearing-safe-at-best bang,
        // just without the sharpest top end and the long rolling report
        this._sample(key, node, t + delay, isPlayer ? 1.8 : 2.2, { lp: isPlayer ? 6500 : Math.min(lp || 6500, 5500), dur: 0.5, rate: rate * 0.97, vary, bright: 0.7 });
      } else {
        // unsuppressed: the full report, a low punch under it, and the slap of it coming back off the land
        this._sample(key, node, t + delay, isPlayer ? 2.5 : 3.0, { lp, rate, vary, dur: tail, bright: 1 });
        if (!distant && !isPlayer) {
          const big = id === 'sniper' ? 1.4 : id === 'pistol' ? 0.7 : 1;
          this._tone(node, t + delay, 0.16, 95, 34, (isPlayer ? 0.9 : 0.6) * big, 'sine');
          if (isPlayer) this._noise(node, t, 0.03, 5200, 0.8, 0.35 * big, 'highpass');
          // (no delayed low-passed slap-back here any more: it was the 'cavernous' echo behind every shot)
        }
      }
      return;
    }
    if (suppressed) { // a flat cough and the action cycling
      const v = id === 'sniper' ? 1.1 : 0.9;
      this._noise(node, t, 0.1, 1300, 0.6, v); this._noise(node, t, 0.16, 420, 0.8, v * 0.8);
      this._noise(node, t + 0.035, 0.03, 3200, 2, v * 0.3);
      this._tone(node, t, 0.08, 150, 55, v * 0.45, 'triangle');
      return;
    }
    if (id === 'sniper') {
      this._noise(node, t, far ? 0.4 : 0.28, far ? 600 : 1100, 0.5, isPlayer ? 1.0 : 1.0);
      this._tone(node, t, 0.3, 110, 38, isPlayer ? 0.85 : 0.6, 'sawtooth');
      if (!far) this._noise(node, t, 0.09, 3400, 1, 0.4, 'highpass');
    } else if (id === 'smg') {
      this._noise(node, t, far ? 0.18 : 0.09, far ? 900 : 2100, 0.6, isPlayer ? 0.75 : 0.9);
      this._tone(node, t, 0.08, 190, 70, isPlayer ? 0.5 : 0.4, 'triangle');
    } else {
      this._noise(node, t, far ? 0.25 : 0.14, far ? 700 : 1600, 0.6, isPlayer ? 0.9 : 1.0);
      this._tone(node, t, 0.12, 140, 50, isPlayer ? 0.7 : 0.5, 'triangle');
      if (!far) { this._noise(node, t, 0.05, 4500, 1, 0.3, 'highpass'); this._noise(node, t + 0.03, 0.02, 3600, 3, 0.2); } // crack, then the bolt
    }
  }
  hit(head) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (head) { this._tone(this.master, t, 0.18, 1800, 1500, 0.25, 'sine'); this._tone(this.master, t + 0.03, 0.15, 2400, 2200, 0.15); }
    else this._tone(this.master, t, 0.06, 900, 700, 0.18, 'square');
  }
  shieldHit() { if (this.ctx && !this._sample('hit_plate', this.master, this.ctx.currentTime, 0.35)) this._tone(this.master, this.ctx.currentTime, 0.1, 1300, 600, 0.12, 'sawtooth'); } // a round on a plate
  hurt() { if (this.ctx) this._noise(this.master, this.ctx.currentTime, 0.12, 300, 1, 0.5); }
  bite() { if (this.ctx) { const t = this.ctx.currentTime; this._noise(this.master, t, 0.28, 190, 0.8, 1.1); this._noise(this.master, t + 0.05, 0.09, 420, 2, 0.6); this._tone(this.master, t, 0.22, 75, 38, 0.5, 'sine'); } } // a shark, under water: a dull blow, felt more than heard
  kill() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone(this.master, t, 0.12, 600, 600, 0.2, 'square');
    this._tone(this.master, t + 0.1, 0.25, 900, 900, 0.2, 'square');
  }
  click() { if (this.ctx) this._tone(this.master, this.ctx.currentTime, 0.03, 2000, 1500, 0.1, 'square'); }
  // mechanical gun sounds, timed by the reload animation
  _clack(at, freq, vol, dur = 0.05) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at;
    this._noise(this.master, t, dur, freq, 3, vol);
    this._tone(this.master, t, dur * 0.8, freq * 0.16, freq * 0.08, vol * 0.35, 'square');
  }
  _foley(k, vol = 0.7, at = 0) { return this.ctx && this._sample(k, this.master, this.ctx.currentTime + at, vol, { vary: 0.03 }); }
  magOut() { if (!this._foley('magout')) { this._clack(0, 2300, 0.4); this._clack(0.07, 1200, 0.25, 0.1); } }
  magIn() { if (!this._foley('magin')) { this._clack(0, 1300, 0.6, 0.07); this._clack(0.05, 2600, 0.35); } }
  seat() { if (!this._foley('seat', 0.5)) this.click(); }
  chBack() { if (!this._foley('chback')) this._clack(0, 1900, 0.5, 0.09); } // the M4's charging handle
  chFwd() { if (!this._foley('chfwd')) this._clack(0, 2900, 0.6, 0.05); }
  rackBack() { if (!this._foley('boltback')) this._clack(0, 1900, 0.5, 0.09); }
  rackFwd() { if (!this._foley('boltfwd')) { this._clack(0, 2900, 0.6, 0.05); this._clack(0.03, 1100, 0.4, 0.07); } }
  gear() { if (this.ctx) { const t = this.ctx.currentTime; this._noise(this.master, t, 0.05, 3200, 2, 0.05); this._noise(this.master, t + 0.05, 0.04, 1800, 2, 0.05); } }
  // a fingertip on the phone's screen: a soft, dull tap (scripts/cut_taps.py)
  phoneTap() { if (this.ctx) this._sample('tap', this.master, this.ctx.currentTime, 0.5 + Math.random() * 0.25, { vary: 0.05 }); }
  // bolt cutters on a padlock, step by step (campaign.js CUT): bite, strain, snap, drop (scripts/cut_lock.py)
  // wire cutters through one link of a fence: the same jaws on thinner steel, and the wire ringing on for a moment. Then the flap pushed through
  snip(pos) { if (!this.ctx) return; const { node } = this._out(pos), t = this.ctx.currentTime; this._sample('lock_snap', node, t, 0.5, { rate: 1.75, vary: 0.09, dur: 0.16 }); this._sample('lock_bite', node, t, 0.3, { rate: 1.5, vary: 0.1, dur: 0.14 }); for (const [f, v] of [[3150, 0.018], [4870, 0.01]]) this._tone(node, t + 0.012, 0.16, f * (0.94 + Math.random() * 0.12), f * 0.985, v, 'sine'); }
  wire(pos) { if (!this.ctx) return; const { node } = this._out(pos), t = this.ctx.currentTime; for (let i = 0; i < 5; i++) this._sample('lock_strain', node, t + i * 0.075 + Math.random() * 0.03, 0.34 - i * 0.045, { rate: 1.7, vary: 0.2, dur: 0.12 }); for (let i = 0; i < 9; i++) { const f = 2600 + Math.random() * 3200; this._tone(node, t + Math.random() * 0.42, 0.09, f, f * 0.97, 0.012, 'sine'); } }
  lock(k, pos, vol = 1, at = 0) { if (this.ctx) { const { node } = this._out(pos); this._sample('lock_' + k, node, this.ctx.currentTime + at, vol, { vary: 0.03 }); } }
  spotted() { if (this.ctx) { const t = this.ctx.currentTime; this._tone(this.master, t, 0.35, 300, 210, 0.14, 'sawtooth'); this._noise(this.master, t, 0.1, 700, 1, 0.2); } }
  // Time all but stops, or goes on: a blow felt more than heard, and all there is to hear dulled until then (reflex.js)
  slowed(on) {
    if (!this.ctx) return; const t = this.ctx.currentTime; this.deaf.frequency.cancelScheduledValues(t); this._to(this.deaf.frequency, on ? 1900 : 20000, t, on ? 0.05 : 0.16);
    if (on) { this._tone(this.master, t, 0.9, 92, 34, 0.55, 'sine'); this._noise(this.master, t, 0.5, 240, 0.7, 0.3); } else this._noise(this.master, t, 0.35, 520, 0.6, 0.12);
  }
  // Riding along with a round (bullettime.js): the air tearing past it, rising as it nears; and the dull blow at the end
  whiz(sec) { if (!this.ctx) return; const t = this.ctx.currentTime, n = Math.max(3, Math.round(sec / 0.3)); for (let i = 0; i < n; i++) this._noise(this.master, t + 0.1 + i * sec / n, sec / n * 1.9, 420 + 520 * i / n, 1.1, 0.07 + 0.1 * i / n); }
  thud() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(this.master, t, 0.22, 120, 42, 0.6, 'sine'); this._noise(this.master, t, 0.09, 900, 0.8, 0.5); }
  drone(on) { if (this.ctx) { const t = this.ctx.currentTime; this._tone(this.master, t, 0.5, on ? 140 : 320, on ? 340 : 120, 0.1, 'sawtooth'); this._noise(this.master, t, 0.5, 1600, 2, 0.12); } }
  pickup() { if (this.ctx) { const t = this.ctx.currentTime; this._tone(this.master, t, 0.08, 700, 1100, 0.2); this._tone(this.master, t + 0.07, 0.1, 1100, 1400, 0.15); } }
  swing() { if (this.ctx) this._noise(this.master, this.ctx.currentTime, 0.18, 900, 0.8, 0.25); }
  build(pos = null) {
    if (!this.ctx) return;
    const { node, gain } = this._out(pos);
    if (gain < 0.05) return;
    const t = this.ctx.currentTime;
    this._tone(node, t, 0.08, 300, 200, 0.4, 'triangle'); this._noise(node, t, 0.1, 800, 1, 0.4);
  }
  chest(pos = null) {
    if (!this.ctx) return;
    const { node, gain } = this._out(pos);
    if (gain < 0.05) return;
    const t = this.ctx.currentTime;
    [880, 1100, 1320, 1760].forEach((f, i) => this._tone(node, t + i * 0.06, 0.25, f, f, 0.12));
  }
  heal() { if (this.ctx) { const t = this.ctx.currentTime; this._tone(this.master, t, 0.3, 500, 900, 0.15); } }
  meal(k, vol) { if (this.ctx) this._sample(k, this.master, this.ctx.currentTime, vol, { vary: 0.05 }); } // (supplies.js)
  velcro() { if (this.ctx) this._sample('velcro', this.master, this.ctx.currentTime, 0.6, { vary: 0.05 }); }
  // a field dressing going on: each pass of it round him, or the pull that tightens it
  wrap(pull = false, vol = 0.5) { if (this.ctx) this._sample(pull ? 'wrap_pull' : 'wrap', this.master, this.ctx.currentTime, vol, { vary: 0.05 }); }
  dogBark(pos) { if (this.ctx) { const { node } = this._out(pos); this._sample('dog_bark', node, this.ctx.currentTime, 0.95, { vary: 0.05 }); } }
  dogGrowl(pos) { if (this.ctx) { const { node } = this._out(pos); this._sample('dog_growl', node, this.ctx.currentTime, 0.7, { vary: 0.05 }); } }
  wolfHowl(pos) { if (this.ctx) { const { node } = this._out(pos); this._sample('wolf_howl', node, this.ctx.currentTime, 0.8, { vary: 0.03 }); } } // (wolf.js)
  wolfYelp(pos) { if (this.ctx) { const { node } = this._out(pos); this._sample('wolf_yelp', node, this.ctx.currentTime, 1, { vary: 0.06 }); } }
  wolfGrowl(pos) { if (this.ctx) { const { node } = this._out(pos); this._sample('dog_growl', node, this.ctx.currentTime, 1, { rate: 0.72, vary: 0.05 }); } }
  zip() { if (this.ctx) this._sample('zip', this.master, this.ctx.currentTime, 0.75, { vary: 0.03 }); } // (round a prisoner's wrists: arrest.js)
  // a rifle let fall
  clatter(pos) { if (!this.ctx) return; const { node } = this._out(pos), t = this.ctx.currentTime; this._noise(node, t, 0.09, 320, 1, 0.5); this._noise(node, t, 0.04, 2600, 4, 0.16); this._noise(node, t + 0.09, 0.05, 1900, 4, 0.1); this._noise(node, t + 0.11, 0.07, 280, 1, 0.22); }
  cloth() { if (this.ctx) this._noise(this.master, this.ctx.currentTime, 0.2, 2400 + Math.random() * 800, 0.8, 0.1); }
  gulp() { if (this.ctx) { const t = this.ctx.currentTime; this._tone(this.master, t, 0.09, 190, 90, 0.3); this._tone(this.master, t + 0.08, 0.08, 120, 210, 0.16); } }
  jump() { if (this.ctx) this._noise(this.master, this.ctx.currentTime, 0.06, 500, 1, 0.15); }
  land() { if (this.ctx) this._noise(this.master, this.ctx.currentTime, 0.1, 250, 1, 0.35); }
  // boots, on whatever is underfoot: snow up the mountain, boards or concrete on a structure, else earth and grass
  step(pos) {
    if (!this.ctx || (this.game && this.game.stage && this.game.stage.cast)) return; // (none behind the start screen, where the garrison goes about its rounds)
    const { node, gain } = this._out(pos); if (gain < 0.1) return;
    const p = pos || this.listener, w = this.game && this.game.world;
    let s = 'grass';
    if (w) {
      if (p.y < 10 && inPool(p.x, p.z) > 0.2) this._noise(node, this.ctx.currentTime, 0.13, 1100 + Math.random() * 500, 0.8, pos ? 0.16 : 0.05); // (through the red pool on the floor of the pit)
      const up = p.y - w.heightAt(p.x, p.z);
      if (w.below(p)) s = 'concrete'; else if (up > 0.25) s = up > 1.5 && !(w.rigs && w.decks.some((d) => Math.abs(p.x - (d.minX + d.maxX) / 2) < 60 && Math.abs(p.z - (d.minZ + d.maxZ) / 2) < 60)) ? 'wood' : 'concrete'; // (no boards on the oil rigs, or on the harbour's quays)
      else if (w.biomeId(p.x, p.z) === 'snow') s = 'snow';
    }
    if (!this._sample('step_' + s, node, this.ctx.currentTime, pos ? 0.25 : 0.055, { vary: 0.08 })) this._noise(node, this.ctx.currentTime, 0.05, 400 + Math.random() * 200, 1.5, 0.1);
  }
  // a body scraping over the ground
  drag() { if (this.ctx) { const t = this.ctx.currentTime; this._noise(this.master, t, 0.45, 380, 0.7, 0.09); this._noise(this.master, t + 0.1, 0.3, 1100, 1, 0.03); } }
  // his crate set down, bumped or carried along (box.js): boards, lower than any step on them
  crate(vol, rate = 0.8) { if (this.ctx) this._sample('step_wood', this.master, this.ctx.currentTime, vol, { rate, vary: 0.07 }); }
  // a boot on a ladder's rung: his own footstep, now and then (player.js)
  rung() { if (this.ctx) this._sample('step_concrete', this.master, this.ctx.currentTime, 0.06, { rate: 0.92, vary: 0.08 }); }
  victory() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this._tone(this.master, t + i * 0.13, 0.3, f, f, 0.2, 'triangle'));
  }
  defeat() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [392, 330, 262].forEach((f, i) => this._tone(this.master, t + i * 0.22, 0.45, f, f * 0.97, 0.16, 'triangle'));
  }
  // A heartbeat when badly hurt.
  ambience(dt, player) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.beatT -= dt;
    if (player.alive && player.mode === 'ground' && player.health < 30 && this.beatT <= 0) {
      this.beatT = 0.95;
      this._tone(this.master, t, 0.12, 70, 45, 0.45);
      this._tone(this.master, t + 0.2, 0.12, 62, 40, 0.3);
    }
  }
  // his own AT4: a flat, hard crack, over at once
  at4() { if (!this.ctx) return; const t = this.ctx.currentTime; this._sample('explosion', this.master, t, 1.5, { rate: 1.55, vary: 0.02, dur: 0.75 }); this._sample('e_rifle', this.master, t, 1.1, { rate: 0.62, vary: 0.02 }); }
  explosion(pos) {
    if (!this.ctx) return;
    const { node } = this._out(pos), d = this._spatial(pos).d || 0, t = this.ctx.currentTime + Math.min(1.2, d / SPEED_OF_SOUND);
    if (this._sample(d > 90 && this.has('explosion_far') ? 'explosion_far' : 'explosion', node, t, 2.2, { vary: 0.06, lp: Math.max(700, 14000 - d * 60) })) {
      this._noise(node, t + 0.1, 2.4, 160, 0.6, 0.8); // and the roll of it round the hills
      return;
    }
    this._noise(node, t, 1.1, 130, 0.5, 2.6); this._noise(node, t, 0.35, 700, 0.5, 1.4); this._noise(node, t + 0.1, 2.0, 260, 0.6, 0.7);
    this._tone(node, t, 0.7, 75, 24, 1.6, 'sine');
  }
  // a mortar round on its way down: a thin whistle, falling and growing until it strikes
  incoming(pos, secs) {
    if (!this.ctx || secs < 0.2) return; const { node, gain } = this._out(pos); if (gain < 0.03) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true;
    f.type = 'bandpass'; f.Q.value = 14; f.frequency.setValueAtTime(2500, t); f.frequency.exponentialRampToValueAtTime(850, t + secs); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.1, t + secs * 0.95); g.gain.linearRampToValueAtTime(0, t + secs);
    s.connect(f).connect(g).connect(this._real(node)); s.start(t, Math.random() * 0.5); s.stop(t + secs + 0.02);
  }
  // the tubes firing, a long way off
  tube(wait = 0) { if (this.ctx) this._sample(this.has('explosion_far') ? 'explosion_far' : 'explosion', this.master, this.ctx.currentTime + wait, 0.2, { vary: 0.05, lp: 500 }); }
  // Always-on voices for the few sounds there is no recording of (the general synthesis above is off).
  _zt(out, t, dur, f0, f1, vol, type = 'sine') {
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this._real(out)); o.start(t); o.stop(t + dur + 0.03);
    return o;
  }
  _zn(out, t, dur, freq, q, vol, type = 'bandpass') {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this._real(out)); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
    return g;
  }
  // a spent case tinkling on the ground
  casing(pos) { if (this.ctx) { const { node } = this._out(pos); this._sample('casing', node, this.ctx.currentTime, 1.1, { vary: 0.05 }); } }
  // the butt of a pistol on a man's skull: a hard knock with a dull one under it
  whip() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this._noise(this.master, t, 0.035, 2100, 1.4, 0.5); this._tone(this.master, t, 0.09, 210, 85, 0.6, 'triangle'); this._noise(this.master, t + 0.01, 0.12, 420, 1.2, 0.45);
  }
  // a knife going in, and the muffled end of a shout
  stab() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._noise(this.master, t, 0.09, 1500, 0.9, 0.4); this._tone(this.master, t + 0.02, 0.12, 130, 60, 0.45, 'triangle');
    this._noise(this.master, t + 0.05, 0.3, 480, 2.5, 0.28);
  }
  clink(pos) { if (this.ctx) { const { node } = this._out(pos), t = this.ctx.currentTime; this._tone(node, t, 0.05, 1900, 1500, 0.2, 'triangle'); this._noise(node, t, 0.04, 2600, 2, 0.2); } }
  // a demolition charge: 'beep' its timer, 'key', 'switch', 'pouch' as it is set
  charge(k, pos, vol = 1) { if (this.ctx) { const { node } = this._out(pos); this._sample('c4_' + k, node, this.ctx.currentTime, vol, { vary: k === 'beep' ? 0 : 0.04 }); } }
  // cables shorting out
  zap(pos) { if (this.ctx) { const { node } = this._out(pos), t = this.ctx.currentTime; for (let i = 0; i < 7; i++) { const a = t + i * 0.05 + Math.random() * 0.16; this._zn(node, a, 0.05 + Math.random() * 0.06, 2400 + Math.random() * 2600, 1.2, 0.5); this._zt(node, a, 0.05, 120, 90, 0.16, 'sawtooth'); } } }
  sirenOn(key) { return !!(this.alarms && this.alarms.some((a) => a.key === key)); }
  // the siren's horn shot out: it dies away with a falling whine
  stopSiren(key, down = 1.2) { // down: seconds to run down (switched off, it takes its time)
    if (!this.alarms) return;
    for (const a of [...this.alarms]) {
      if (a.key !== key) continue;
      const t = this.ctx.currentTime;
      a.s.playbackRate.cancelScheduledValues(t); a.s.playbackRate.setValueAtTime(a.s.playbackRate.value, t); a.s.playbackRate.linearRampToValueAtTime(0.35, t + down);
      a.g.gain.cancelScheduledValues(t); a.g.gain.setValueAtTime(a.g.gain.value, t); a.g.gain.linearRampToValueAtTime(0, t + down + 0.1);
      a.s.stop(t + down + 0.15); this.alarms.splice(this.alarms.indexOf(a), 1);
    }
  }
  // The soundscape: wind that rises and falls with the gusts you can see, birds by day in the woods,
  // insects at night, frogs in the swamp. Kept low, dipped further for a few seconds after any gunfire
  // or explosion, and muffled indoors. m: { w: biome weights [forest, snow, desert, swamp, autumn],
  // night, gust 0..1, indoor }
  // The ambush, as it was heard from a long way off: bursts back and forth, a blast, and then nothing. (opening.js)
  farFight(on) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    if (this.far) { const f = this.far; this.far = null; this._to(f.gain, 0, t, 0.25); setTimeout(() => f.disconnect(), 2500); }
    if (!on || !this.buf) return;
    const out = this.far = c.createGain(); out.gain.value = 1; out.connect(this.master);
    const burst = (at, k, n, gap, vol, lp) => { for (let i = 0; i < n; i++) this._sample(k, out, t + at + i * gap * (0.93 + Math.random() * 0.14), vol, { lp, vary: 0.03 }); };
    burst(0.35, 'e_ak', 1, 0, 0.5, 1100); burst(0.9, 'e_ak', 5, 0.1, 0.55, 1000); burst(1.15, 'e_rifle', 3, 0.42, 0.5, 900); burst(1.9, 'e_car', 4, 0.085, 0.42, 1200);
    burst(2.5, 'e_ak', 7, 0.1, 0.5, 850); burst(3.4, 'e_car', 3, 0.09, 0.38, 1100); burst(3.9, 'e_rifle', 2, 0.6, 0.45, 900); this._sample('explosion_far', out, t + 4.3, 0.8, { lp: 1200 });
    burst(5.3, 'e_ak', 4, 0.105, 0.36, 750); burst(6.4, 'e_car', 2, 0.3, 0.28, 900); burst(7.6, 'e_rifle', 1, 0, 0.3, 700);
  }
  setAmbience(v) { this.ambVol = v; }
  scape(dt, m) {
    if (!this.ctx || !this.buf) return;
    const c = this.ctx, t = c.currentTime;
    if (!this.amb) {
      this.amb = {}; this.ambBus = c.createGain(); this.ambBus.gain.value = 0;
      this.ambLp = c.createBiquadFilter(); this.ambLp.type = 'lowpass'; this.ambLp.frequency.value = 16000; this.ambLp.Q.value = 0.5;
      this.ambBus.connect(this.ambLp).connect(this.master);
    }
    const [forest, snow, desert, swamp, autumn] = m.w, day = m.night ? 0 : 1, wild = Math.max(0, 1 - snow - desert);
    const land = m.land ?? 1, want = { // (no birds, insects or frogs out at sea)
      amb_wind: (0.25 + 0.5 * m.gust) * (0.6 + 0.5 * snow + 0.3 * desert),
      amb_birds: day * Math.min(1, forest + autumn + swamp * 0.4) * wild * 0.8 * land,
      amb_night: (1 - day) * Math.min(1, forest + autumn + swamp + desert * 0.5) * (1 - snow) * 0.7 * land,
      amb_swamp: swamp * 0.8 * land,
    };
    for (const k in want) {
      const L = this._land(k, want[k], t); if (L) this._to(L.g.gain, want[k], t, k === 'amb_wind' ? 0.6 : 2.5);
    }
    const duck = t - (this.loudAt ?? -99) < 6 ? 0.4 : 1;
    this._to(this.ambBus.gain, (this.ambVol ?? 0.5) * 0.2 * duck * (m.indoor ? 0.45 : 1), t, duck < 1 ? 0.15 : 1.8);
    this._to(this.ambLp.frequency, m.indoor ? 650 : 16000, t, 0.3);
  }
  // Base alarm: a recording of a real motor siren winding up and down (public domain, Wikimedia
  // Commons, "Civil-defense-siren-waver.ogg"). It carries a long way, duller and quieter with distance,
  // and follows you as you move. It wails until stopSiren (alarms.js says when).
  siren(pos) {
    if (!this.ctx) return;
    const key = pos.key || pos, at = { x: pos.x, y: pos.y ?? (pos.h || 0) + 8, z: pos.z };
    if (this.alarms && this.alarms.some((a) => a.key === key)) return; // already wailing
    if (this.has('alarm')) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
      s.buffer = this.buf.alarm[0]; s.loop = true; [s.loopStart, s.loopEnd] = SIREN; s.playbackRate.value = 0.97 + Math.random() * 0.06;
      f.type = 'lowpass'; f.Q.value = 0.4;
      s.connect(f).connect(g).connect(p).connect(this.master);
      const a = { at, f, g, p, s, key }; (this.alarms || (this.alarms = [])).push(a); this._alarmMix(a, true);
      s.onended = () => { const i = this.alarms.indexOf(a); if (i >= 0) this.alarms.splice(i, 1); };
      s.start();
      return;
    }
    const { node } = this._out(at), t = this.ctx.currentTime;
    for (let i = 0; i < 7; i++) { this._tone(node, t + i * 1.5, 0.95, 340, 620, 0.5, 'sawtooth'); this._tone(node, t + i * 1.5 + 0.8, 0.75, 620, 340, 0.35, 'sawtooth'); }
  }
}
