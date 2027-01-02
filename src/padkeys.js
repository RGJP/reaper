// What the buttons of a controller are called and look like, and everything the screen says about keys put in those terms while one is in
// use. The game's own lines name the keys of the keyboard; they are turned into buttons only as they are shown. See pad.js for the playing.
// PAD.on: a controller is what he is playing with (the last thing touched). ps: PlayStation's symbols rather than Xbox's letters.
export const PAD = { on: false, ps: false, sense: false, sig: '', hold: false, heli: false, drone: false };

// He is playing with his fingers on the glass: on a phone or a tablet, as long as no controller is in use there. (TOUCH, in touch.js, only says what kind of device it is.)
const glass = typeof document !== 'undefined' && document.documentElement.classList.contains('touch');
export const fingers = () => glass && !PAD.on;

const svg = (d, fill) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2"'}/></svg>`;
const SHAPES = { A: svg('M3 3l10 10M13 3L3 13'), B: svg('M8 2.4a5.6 5.6 0 1 0 .01 0z'), X: svg('M3 3h10v10H3z'), Y: svg('M8 2.4l6 10.8H2z') };
const ARM = { UP: 'M6 1h4v5H6z', DOWN: 'M6 10h4v5H6z', LEFT: 'M1 6h5v4H1z', RIGHT: 'M10 6h5v4h-5z' }; // the cross, with the arm that is meant filled in
const dpad = (k) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 1h4v5h5v4h-5v5H6v-5H1V6h5z" fill="none" stroke="currentColor" stroke-width="1.2"/>${ARM[k] ? `<path d="${ARM[k]}" fill="currentColor"/>` : ''}</svg>`;
const NAMES = { // in words, for a line of plain text: Xbox, then PlayStation
  A: ['A', '✕'], B: ['B', '○'], X: ['X', '□'], Y: ['Y', '△'], LB: ['LB', 'L1'], RB: ['RB', 'R1'], LT: ['LT', 'L2'], RT: ['RT', 'R2'], L3: ['LS click', 'L3'], R3: ['RS click', 'R3'], LS: ['Left stick', 'Left stick'], RS: ['Right stick', 'Right stick'],
  UP: ['D-pad up', 'D-pad up'], DOWN: ['D-pad down', 'D-pad down'], LEFT: ['D-pad left', 'D-pad left'], RIGHT: ['D-pad right', 'D-pad right'], DPAD: ['D-pad', 'D-pad'], VIEW: ['View', 'Share'], MENU: ['Menu', 'Options'],
};
export const padName = (k) => (PAD.ps && k === 'VIEW' && PAD.sense ? 'Create' : NAMES[k] ? NAMES[k][PAD.ps ? 1 : 0] : k);
const face = (k) => `<span class="pg" title="${padName(k)}">${PAD.ps && SHAPES[k] ? SHAPES[k] : ARM[k] || k === 'DPAD' ? dpad(k) : padName(k)}</span>`;
export const glyphs = (t) => t.replace(/\{([A-Z0-9]+)\}/g, (m, k) => (NAMES[k] ? face(k) : m));
const words = (t) => t.replace(/\{([A-Z0-9]+)\}/g, (m, k) => (NAMES[k] ? padName(k) : m));

// The keys of the keyboard, as buttons. What a button does can depend on where he is: in the drone, in a helicopter, with a magazine to change.
const KEYS = { 'Hold E': 'Hold {X}', G: '{LEFT}', V: '{L3}', 'Middle mouse': '{R3}', Space: '{A}', K: 'Hold {LEFT}', B: 'Hold {LB}', J: 'Hold {VIEW}', M: '{VIEW}', U: '{DOWN}', I: '{DOWN}', N: '{UP}', 'Hold X': 'Hold {Y}', 'W/S': '{LS}', 'A/D': '{LS}', 'Space/C': '{RT} {LT}', Shift: 'Full {LS}', LMB: '{RT}', T: '{LB}', L: '{RIGHT}', C: '{B}' };
const keyOf = (k) => (k === 'E' ? (PAD.hold ? 'Hold {X}' : '{X}') : k === 'F' ? (PAD.heli ? '{Y}' : 'Hold {Y}') : PAD.heli && k === 'LMB' ? '{RB}' : PAD.heli && k === 'Space' ? '{RT}' : PAD.drone && k === 'G' ? '{RB}' : KEYS[k]);
// a line with its keys in <b>...</b>
export const padKeys = (html) => (PAD.on && html ? html.replace(/<b>([^<]{1,14})<\/b>/g, (m, k) => { const q = keyOf(k); return q ? `<b>${glyphs(q)}</b>` : m; }) : html);
// a line of plain text
export const padText = (t) => {
  if (!PAD.on || typeof t !== 'string') return t;
  return t.replace('C down · Space up', () => words('{B} down · {A} up')).replace('Shift boost · Space brake', () => words('{RT} all the way: boost · {A} brake')).replace('Space climb · C descend', () => words('{RT} climb · {LT} descend'))
    .replace(/\b([Pp]ress|[Hh]old) ([A-Z])\b(?!')/g, (m, v, k) => { const q = k === 'E' ? '{X}' : keyOf(k); if (!q) return m; const w = words(q); return /^Hold /.test(w) ? (/^[PH]/.test(v) ? w : 'h' + w.slice(1)) : `${v} ${w}`; });
};

// The Controls page.
export const PAD_GROUPS = [
  ['On foot', [['{LS}', 'move: a little to walk slowly, all the way to run'], ['{RS}', 'look'], ['{L3}', 'sprint until you let the stick go'], ['{A}', 'jump · vault · climb · lying or crouched: up one step'], ['{B}', 'crouch · hold: lie flat'], ['{X}', 'reload · hold: use, pick up, get in · at a fence: cut a way through'], ['{DOWN}', 'apply a bandage · replace a broken plate'], ['{LB}', 'swap shoulder · hold: wheel of vehicles, crate, fire mode, goggle gain'], ['{LEFT}', 'from behind: drag him off, again: knock out · drag a body']]],
  ['Combat', [['{LT}', 'aim down sights · grenade in hand: back to the gun'], ['{RT}', 'fire: without the sights, at the white dot · use item'], ['{RB}', 'hold: wheel of guns, grenades, C4 · point with the right stick, let go'], ['{Y}', 'last gun · hold: frag in hand, let go to throw · aim button cancels'], ['{R3}', 'from behind: hold him up and tie his hands · face to face: knife'], ['{L3}', 'from behind: knife takedown'], ['{LEFT}', 'hold: detonate your C4']]],
  ['While aiming', [['{LEFT} / {RIGHT}', 'hold: lean'], ['{LB}', 'mark for your teammate · again: execute'], ['{DOWN}', 'the dog harasses him · again: call him back'], ['{R3}', 'a man further off: the dog kills him'], ['{L3}', 'MK18 magnifier in / out']]],
  ['Kit', [['{UP}', 'recon drone'], ['{RIGHT}', 'nods · thermal · off'], ['{LB}', 'hold: wheel for the motorbike, 4x4, boat, helicopter, crate, fire mode, goggle gain'], ['{VIEW}', 'map · hold: mission briefing'], ['{MENU}', 'pause']]],
  ['Drone', [['{LS} / {RS}', 'fly · look'], ['{L3}', 'fast, until you let the stick go'], ['{RT} / {LT}', 'up · down'], ['{RB}', 'hold 2 s: air support, let go to cancel'], ['{LB}', 'hold 2 s: send three of BANDIT\'s men in'], ['{Y}', 'hold: explode'], ['{X}', 'EMP on a generator close by'], ['{UP}', 'bring it back'], ['{RIGHT}', 'nods · thermal · off']]],
  ['Vehicles', [['{RT} / {LT}', 'gas · brake and reverse: as far as you press it, all the way to boost'], ['{LS}', 'steer'], ['{A}', 'hand brake'], ['{X}', 'get out'], ['{LEFT}', 'hold: detonate your C4, from any vehicle'], ['Boat', 'left stick drives, so both hands are free to aim and fire · hold {X} to get out'], ['Heli', 'left stick moves, right stick turns · {RT} {LT} up, down · {RB} gun · {Y} fast rope · hold {X} to bail out'], ['Chute', '{A} opens · left stick steers · all the way up: nosedive · down: brake']]],
  ['Map and menus', [['{LS}', 'map: move the pointer · menu: choose'], ['{RS}', 'map: drag it · menu: scroll'], ['{A}', 'select · held on a spot of the map: airdrop'], ['{LT} / {RT}', 'map: zoom'], ['{Y}', 'map: list of missions'], ['{LB} / {RB}', 'pause: page before, page after'], ['{B}', 'back']]],
];
// How a thing is done, for the field manual: by what it says for the keyboard.
const HOW = {
  'C · X': '{B} · hold {B}', 'Esc · Settings': '{MENU} Settings', LMB: '{RT}', 0: 'Hold {LB}, Crate', 'Middle mouse · G': '{R3} · {LEFT}', 'LMB or RMB · C X': '{RT} or {LT} · {B}', 3: 'Hold {RB}', 4: 'Hold {RB}', '-, hold LMB': 'Hold {RB}, then hold {RT}', G: '{LEFT}', 'Hold E': 'Hold {X}', J: 'Hold {VIEW}',
  'Middle mouse': '{R3}', 'LMB or RMB': '{RT} or {LT}', 'G again': '{LEFT} again', RMB: '{LT}', '1 – 5': '{Y} or hold {RB}', V: '{L3} while aiming', R: '{X}', Z: 'Hold {LB}, Fire mode', 'Q · E': 'Hold {LEFT} · {RIGHT}', Q: '{LB}', '5, LMB': 'Hold {RB}, then {RT}', F: 'Hold {Y}', 7: 'Hold {RB}, then hold {RT}', 8: 'Hold {RB}, then hold {RT}', '9 then LMB': 'Hold {RB}, then {RT}', '9, hold LMB': 'Hold {RB}, then hold {RT}',
  K: 'Hold {LEFT}', U: '{DOWN}', I: '{DOWN}', E: '{X}', 'G while aiming': '{DOWN} while aiming', 'Middle mouse while aiming, from a distance': '{R3} while aiming, from a distance', T: '{LB}', 'T again': '{LB} again', Y: 'Hold {LB}, Call off', L: '{RIGHT}', '[ · ]': 'Hold {LB}, Darker · Brighter', N: '{UP}', 'Hold G 2 s': 'Hold {RB} 2 s', 'Hold T 2 s': 'Hold {LB} 2 s', 'Hold X ½ s': 'Hold {Y} ½ s',
  Shift: '{L3}', Space: '{A}', 'W A S D': '{LS}', 'A D · S': '{LS}', 'Hold W': '{LS} all the way up', 'B · P · O · H': 'Hold {LB}', 'C dives': '{B} dives', 'RMB, LMB': '{LT}, {RT}', 'Space · C': '{RT} · {LT}', 'E, then Space': 'Hold {X}, then {A}', M: '{VIEW}', 'Click MISSIONS': '{Y}', 'Hold a spot on the map 1 s': 'Hold {A} on the map 1 s',
};
export const padHow = (k, t, what = '') => (t === 'FAST ROPE' ? glyphs('{Y}') : k === 'LMB' && /^fire the helicopter/.test(what) ? glyphs('{RB}') : HOW[k] ? glyphs(HOW[k]) : k || t);
export const padHowKnown = (k) => !!HOW[k];
