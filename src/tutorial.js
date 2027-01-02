// The first minutes on the ground: one small card at a time, each about one control, with the button it is about lit up. Doing
// the thing moves it on; Next does too, and Skip ends it for good. It keeps out of the way while there is shooting. Shown at the
// start of a campaign (save.taught), and again from the pause menu's Controls page.
import { TOUCH } from './touch.js'; import { PAD, glyphs, fingers } from './padkeys.js';

const key = (k) => `<kbd>${k}</kbd>`;
const moved = (g, s) => Math.hypot(g.player.pos.x - s.x, g.player.pos.z - s.z);
// at: what to light up (touch); t: on a touch screen; k: with a keyboard; done(g, s): the player has done it (s: what `from` noted
// when the card came up, with the place he stood). Without `done` it is something there is nothing to try on yet: Next goes on.
const STEPS = [
  { name: 'Move', at: ['.t-stick'], t: 'Slide your left thumb. Push it past the ring to sprint.', k: `${key('W')} ${key('A')} ${key('S')} ${key('D')} to move. Hold ${key('Shift')} to sprint.`, done: (g, s) => moved(g, s) > 5 },
  { name: 'Look', t: 'Drag anywhere on the right side of the screen.', k: 'Move the mouse to look around.', from: (g) => ({ yaw: g.player.yaw }), done: (g, s) => Math.abs(g.player.yaw - s.yaw) > 0.7 },
  { name: 'Stay low', at: ['.t-crouch'], t: 'Tap once to crouch, again to lie flat, again to stand. Low and slow, you are harder to see and hear.', k: `${key('C')} to crouch, ${key('X')} to lie flat. Low and slow, you are harder to see and hear.`, from: (g) => ({ low: g.player.crouch }), done: (g, s) => g.player.crouch !== s.low || g.player.prone },
  { name: 'Climb', at: ['.t-jump'], t: 'Jumps, vaults walls and climbs onto ledges. Walk into a ladder to climb it.', k: `${key('Space')} jumps, vaults walls and climbs onto ledges. Walk into a ladder to climb it.`, from: (g) => ({ low: g.player.crouch }), done: (g, s) => !g.player.onGround || !!g.player.vault || (s.low && !g.player.crouch) },
  { name: 'Aim', at: ['.t-aim'], t: 'Tap to aim down the sights. Tap again to lower the gun.', k: `Hold the right mouse button to aim. ${key('Q')} and ${key('E')} lean.`, done: (g) => g.player.adsT > 0.8 },
  { name: 'Fire', at: ['.t-fire', '.t-reload'], t: 'Hold to fire, drag to correct. Without the sights the round goes to the white dot. While aiming, a tap on the right side fires one round. The round arrow reloads.', k: `Left mouse button to fire: without the sights the round goes to the white dot. ${key('R')} to reload, ${key('Z')} for semi or full auto.`, from: (g) => ({ shot: g.player.lastShot }), done: (g, s) => g.player.lastShot > s.shot },
  { name: 'Reaper Two', at: ['.t-mark'], t: 'Aim at an enemy and tap MARK. He holds on that man until you tap EXEC or fire. His marked shot never misses.', k: `Aim at an enemy and press ${key('T')}. He holds on that man until you press ${key('T')} again or fire. His marked shot never misses. ${key('Y')} calls it off.` },
  { name: 'Your kit', at: ['#hotbar'], t: 'Tap a slot: guns, launcher, grenades, C4. When you are hurt or a plate is broken, a tag shows above the slots: tap INJURED for a bandage, BROKEN PLATE for a new plate. Hold FIRE to aim a grenade, let go to throw.', k: `${key('1')} to ${key('9')} and ${key('-')}: guns, launcher, grenades, C4. Hold the left button to aim a grenade. When you are hurt, press ${key('U')} to apply a bandage; when a plate is broken, ${key('I')} to replace it.`, from: (g) => ({ sel: g.player.sel }), done: (g, s) => g.player.sel !== s.sel },
  { name: 'C4', at: ['#hotbar .slot[data-i="8"]', '.t-deto'], t: 'The slot before last. It sticks to anything: walls, trees, vehicles, men. Tap PLANT close to something, or hold to aim a throw. The red DETONATE button sets off all of it. Stand well back. Every base has boxes of C4: walk over one to pick it up.', k: `${key('9')}. It sticks to anything: walls, trees, vehicles, men. Click close to something, or hold to aim a throw. ${key('K')} sets off all of it. Stand well back.` },
  { name: 'Bullet casing', at: ['#hotbar .slot[data-i="9"]'], t: 'The last slot. Hold FIRE to aim, let go to throw. The nearest guard who hears it land goes over, picks it up and stays there a while: time to creep up on him.', k: `${key('-')}. Hold the left button to aim, let go to throw. The nearest guard who hears it land goes over, picks it up and stays there a while: time to creep up on him.` },
  { name: 'Up close', at: ['.t-knife', '.t-stab', '.t-grab'], t: 'Behind a guard who has not seen you: HOLD UP makes him drop his rifle, and you tie his hands and put him on the ground (EXTRACT then calls a helicopter for him), KNIFE kills him quietly, DRAG takes him by the neck, and he walks where you walk. Take him out of sight, then tap KNOCK OUT. The buttons appear when you are near enough.', k: `Behind a guard who has not seen you: the middle mouse button holds him up: he drops his rifle, and you tie his hands and put him on the ground. Pressed again beside him, it calls a helicopter to fly him out. ${key('V')} takes him down quietly with the knife. ${key('G')} takes him by the neck: walk him out of sight, then ${key('G')} again knocks him out.` },
  { name: 'Hide the bodies', t: 'Stand over a body and tap GRAB to drag it out of sight. Tap again to let go. A body that is found starts a search.', k: `Stand over a body and press ${key('G')} to drag it out of sight, again to let go. A body that is found starts a search.` },
  { name: 'Goggles', at: ['[data-b="nods"]'], t: 'Tap to switch: night vision, thermal, off. G− and G+ below turn them darker or brighter.', k: `${key('L')} switches: night vision, thermal, off. ${key('[')} ${key(']')} turn them darker or brighter.`, from: (g) => ({ op: g.optic || 'off' }), done: (g, s) => (g.optic || 'off') !== s.op },
  { name: 'Drone', at: ['[data-b="drone"]', '.t-recall'], t: 'Tap to send it up. Fly it with the same thumbs; every enemy it sees is marked for you. AIR SUPPORT, held for two seconds, calls mortars on the red circle that appears; let go early to call it off. AMBUSH, held the same way, sends three friendly soldiers to the green circle for half a minute. EXPLODE, held for a moment, sets the drone itself off; EMP, close to a generator, cuts the power. RECALL brings it back.', k: `${key('N')} sends it up. Fly it like you walk; every enemy it sees is marked for you. ${key('G')}, held for two seconds, calls mortars on the red circle that appears; let go early to call it off. ${key('T')}, held the same way, sends three friendly soldiers to the green circle for half a minute. ${key('X')}, held for a moment, sets the drone itself off; ${key('E')}, close to a generator, cuts the power. ${key('N')} brings it back.`, from: () => ({ up: false }), done: (g, s) => { if (g.recon.drone.on) s.up = true; return s.up && !g.recon.drone.on; } },
  { name: 'Motorbike, 4x4, boat, helicopter', at: ['[data-b="more"]'], t: 'Open this menu to have one brought to you (the boat needs water close by). Walk up and tap USE to get on.', k: `${key('B')} brings a motorbike, ${key('P')} a 4x4, ${key('H')} a helicopter, ${key('O')} a boat if there is water close by. ${key('E')} to get on.`, from: (g) => ({ bike: g.player.bike, heli: g.ownHeli, car: g.ownCar, boat: g.ownBoat }), done: (g, s) => (g.player.bike && g.player.bike !== s.bike) || g.ownHeli !== s.heli || g.ownCar !== s.car || g.ownBoat !== s.boat },
  { name: 'Map and briefing', at: ['#minimap', '.objective'], t: 'Tap the minimap for the full map. Every Corvane site is on it: tap one and activate its mission, in any order you like. Tap the map to close it. Tap OBJECTIVES, top left, for what there is to do.', k: `${key('M')} opens the map. Every Corvane site is on it: click one and activate its mission, in any order you like. ${key('J')} opens the briefing.`, from: () => ({ up: false }), done: (g, s) => { if (g.hud.mapOpen || g.campaign.cardT > 0) s.up = true; return s.up && !g.hud.mapOpen && !(g.campaign.cardT > 0); } },
];

// the same with a controller
const PADS = {
  Move: '{LS} to move: a little to walk slowly, all the way to run. Click it, {L3}, to sprint.', Look: '{RS} to look around.', 'Stay low': '{B} to crouch, hold it to lie flat. Low and slow, you are harder to see and hear.', Climb: '{A} jumps, vaults walls and climbs onto ledges. Walk into a ladder to climb it.',
  Aim: 'Hold {LT} to aim. Hold {LEFT} or {RIGHT} to lean.', Fire: '{RT} to fire: without the sights the round goes to the white dot. {X} to reload. Hold {LB} and point at Fire mode for semi or full auto.', 'Reaper Two': 'Aim at an enemy and press {LB}. He holds on that man until you press {LB} again or fire. His marked shot never misses. Hold {LB} and point at Call off to have him back.',
  'Your kit': 'Hold {RB} for the wheel of guns, launcher, grenades and C4: point at one with {RS} and let go. {Y} goes back to the last gun; hold it for a frag at any time, let go to throw. Hold {RT} to aim any other grenade. Hurt, or a plate broken: {DOWN}.',
  C4: 'Hold {RB} and pick it. It sticks to anything: walls, trees, vehicles, men. Press {RT} close to something, or hold it to aim a throw. Hold {LEFT} to set off all of it. Stand well back.', 'Bullet casing': 'Hold {RB} and pick it. Hold {RT} to aim, let go to throw. The nearest guard who hears it land goes over, picks it up and stays there a while: time to creep up on him.',
  'Up close': 'Behind a guard who has not seen you: {R3} holds him up: he drops his rifle, and you tie his hands and put him on the ground. {L3} takes him down quietly with the knife. {LEFT} takes him by the neck: walk him out of sight, then {LEFT} again knocks him out.', 'Hide the bodies': 'Stand over a body and press {LEFT} to drag it out of sight, again to let go. A body that is found starts a search.',
  Goggles: '{RIGHT} switches: night vision, thermal, off. Hold {LB} and point at Goggles to turn them darker or brighter.', Drone: '{UP} sends it up. Fly it like you walk, {RT} and {LT} for up and down; every enemy it sees is marked for you. {RB}, held for two seconds, calls mortars on the red circle that appears; let go early to call it off. {LB}, held the same way, sends three friendly soldiers to the green circle for half a minute. {Y}, held for a moment, sets the drone itself off; {X}, close to a generator, cuts the power. {UP} brings it back.',
  'Motorbike, 4x4, boat, helicopter': 'Hold {LB}, point at one with {RS} and let go: it is brought to you (the boat needs water close by). {X} to get on, held if your magazine is not full.', 'Map and briefing': '{VIEW} opens the map. Every Corvane site is on it: move the pointer with {LS}, pick one with {A} and activate its mission, in any order you like. Hold {VIEW} for the briefing.',
};

export class Tutorial {
  constructor(g) {
    this.g = g; this.on = false; this.lit = [];
    const e = (this.el = document.createElement('div')); e.id = 'tutorial'; e.className = 'z hidden'; e.setAttribute('role', 'status');
    e.innerHTML = `<h5></h5><p></p><div class="row"><div class="marks">${STEPS.map(() => '<i></i>').join('')}</div><button data-a="skip">${TOUCH ? 'Skip all' : `${key('Backspace')} Skip all`}</button><button data-a="next">${TOUCH ? 'Next' : `${key('Enter')} Next`}</button></div>`;
    document.body.appendChild(e);
    for (const b of e.querySelectorAll('button')) b.addEventListener('click', () => (b.dataset.a === 'skip' ? this.finish() : this.next()));
    addEventListener('keydown', (ev) => {
      if (!this.on || !this.shown || ev.repeat) return;
      if (ev.code === 'Enter') { ev.preventDefault(); this.next(); } else if (ev.code === 'Backspace') { ev.preventDefault(); this.finish(); }
    });
  }
  // then(): once it is over, or skipped
  start(then) { this.then = then || (this.on ? this.then : null); this.on = true; this.show(0); } // (started again half way: what was to come after it still does)
  show(i) {
    this.i = i; this.ok = 0; this.t = 0; const g = this.g, s = STEPS[i], q = (x) => this.el.querySelector(x);
    this.was = { x: g.player.pos.x, z: g.player.pos.z, ...(s.from ? s.from(g) : {}) };
    q('h5').textContent = s.name; this.words();
    [...q('.marks').children].forEach((m, k) => { m.className = k < i ? 'done' : k === i ? 'now' : ''; });
    this.el.classList.remove('ok', 'in'); void this.el.offsetWidth; this.el.classList.add('in');
    this.light(s.at);
  }
  // the words of it, for what he plays with: also when he changes over half way
  words() {
    const i = this.i || 0, s = STEPS[i], q = (x) => this.el.querySelector(x), cap = (k, p) => (fingers() ? '' : PAD.on ? `<kbd>${glyphs(p)}</kbd> ` : `${key(k)} `), P = PADS[s.name];
    q('p').innerHTML = fingers() ? s.t : PAD.on && P ? glyphs(P.replace(/\{[A-Z0-9]+\}/g, '<kbd>$&</kbd>')) : s.k;
    q('[data-a="skip"]').innerHTML = `${cap('Backspace', 'Hold {DOWN}')}Skip all`; q('[data-a="next"]').innerHTML = `${cap('Enter', '{DOWN}')}${i === STEPS.length - 1 ? 'Done' : 'Next'}`;
  }
  light(at) {
    for (const e of this.lit) e.classList.remove('taught'); this.lit = [];
    for (const q of at || []) for (const e of document.querySelectorAll(q.startsWith('#') || q === '.objective' ? q : `#touch ${q}`)) { e.classList.add('taught'); this.lit.push(e); }
  }
  next() { if (this.i >= STEPS.length - 1) this.finish(); else this.show(this.i + 1); }
  finish() {
    if (!this.on) return;
    this.on = false; this.light(null); this.see(false);
    this.g.save.taught = true; this.g.campaign.store();
    const f = this.then; this.then = null; if (f) f();
  }
  see(on) { if (this.shown === on) return; this.shown = on; this.el.classList.toggle('hidden', !on); document.getElementById('hud').classList.toggle('learning', on); if (!on) this.light(null); else if (this.on) this.light(STEPS[this.i].at); }
  // every frame, paused or not
  update(dt) {
    if (!this.on) return;
    const g = this.g, pl = g.player, hot = g.time - pl.attackedAt < 8 || g.campaign.groups.some((q) => q.hot && q.members.some((m) => m.alive && m.pos.distanceToSquared(pl.pos) < 150 * 150));
    this.see(g.state === 'play' && g.input.locked && pl.alive && !hot && !g.hud.mapOpen && !(g.campaign.cardT > 0));
    if (g.state !== 'play' || !g.input.locked || hot) return;
    const s = STEPS[this.i]; this.t += dt;
    if (this.lit.length === 0 && this.shown && s.at) this.light(s.at); // (the hotbar is drawn afresh as things change)
    else if (this.lit.some((e) => !e.isConnected)) this.light(s.at);
    if (!this.ok && s.done && this.t > 0.6 && s.done(g, this.was)) { this.ok = this.t; this.el.classList.add('ok'); }
    if (this.ok && this.t - this.ok > 1.1) this.next();
  }
}
