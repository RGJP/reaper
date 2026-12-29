// The field manual, in the pause menu: everything the player can do, each as "You can ...", with how it is done beside it.
// Only what the game really does: whatever is added to it or taken out of it belongs in here too.
import { TOUCH } from './touch.js';

// [what, how on a touch screen, how with a keyboard]; one `how` serves for both, none is needed where the words say it
const MANUAL = [
  ['Stay unseen', [
    ['crouch or lie flat, to be harder to see and hear', '▼', 'C · X'],
    ['all but disappear by lying still in long grass'],
    ['be made out from far off if you stand in the open: the closer the guard, the sooner. Crouch, or keep something in front of you'],
    ['the moment a guard spots you, time slows to a crawl for five seconds and your view swings onto him: aim and fire at normal speed, and if he drops before it ends nobody hears of it. The eye beside the clock shows how many you have left. After three it takes two minutes to come back', 'FIRE', 'LMB'],
    ['hide under a wooden crate and walk about in it. Keep still and guards take it for any other crate', '⋯ Box', '0'],
    ['fool a guard who saw the crate move: he comes right up to look, then leaves. Move again while he is close and he knows'],
    ['creep up on a man under the crate: within reach, knife him or grab him straight out of it. The crate is gone in the same moment', 'KNIFE · DRAG', 'Middle mouse · G'],
    ['throw the crate off and fight at once, or get rid of it by standing up or lying flat. It stops no bullets', 'FIRE or Aim · ▲ ▼', 'LMB or RMB · C X'],
    ['shoot with a silencer on every gun. The M9 is the quietest of them', 'Fourth slot', '4'],
    ['lure a guard away from the others with a bullet casing. You never run out', 'Last slot, hold FIRE', '-, hold LMB'],
    ['drag a body out of sight before somebody finds it', 'GRAB', 'G'],
    ['stop a truck with a body left in the road: the crew get out and look for whoever did it'],
    ['shoot out any light, and work in the dark: floodlights, searchlights, ceiling lights, headlights, the torch on a rifle'],
    ['be seen from much further off at night in any light: a lit room, a floodlight, a fire, headlights, a torch. Put the lamps out before you go in'],
    ['leave a body in the dark: a guard has to come much closer to notice it there'],
    ['cut the power of a whole base at its generator: no lights, and no alarm, until they switch it back on', 'Hold USE', 'Hold E'],
    ['shoot the generator to pieces, so nobody can switch it back on'],
    ['shoot the alarm post, the mast with the red light: no siren, no reinforcements'],
    ['slip in through the gap in a base’s wall. The briefing says which side it is on', 'OBJECTIVES', 'J'],
    ['use the rain: guards hear and see less in it'],
    ['shake off the men hunting you: get out of sight and keep moving, or dive a few metres down'],
    ['be tracked by your boot prints in the snow, so choose your way in'],
  ]],
  ['Up close', [
    ['kill a guard quietly with the knife', 'KNIFE', 'Middle mouse'],
    ['grab an unaware guard from behind and walk him away alive', 'DRAG', 'G'],
    ['knock him out once he is out of sight', 'KNOCK OUT', 'G again'],
  ]],
  ['Shooting', [
    ['fire without the sights: the round goes to the white dot', 'FIRE', 'LMB'],
    ['aim down the sights', 'Aim button', 'RMB'],
    ['switch between the MK18, MP7, MK14, M9 and AT4', 'Tap a slot', '1 – 5'],
    ['swing the MK18’s magnifier in and out', '2×', 'V'],
    ['reach far targets with the MK14’s scope', 'Third slot', '3'],
    ['reload', 'Round arrow', 'R'],
    ['fire single shots or full auto', '⋯ Fire mode', 'Z'],
    TOUCH ? ['fire one exact round while aiming', 'Tap the right side'] : ['lean round a corner while aiming', 'Q · E'],
    ['look over your other shoulder', '⋯ Shoulder', 'Q'],
    ['lie flat, or rest the gun on a wall, for less recoil'],
    ['shoot through leaves, wood, tin and tents. Stone and concrete stop a round'],
    ['be found by your own shots: in a fight, every rifle round past a guard tells him better where you are. Shoot, then move'],
    ['shoot the driver of a truck through its window'],
  ]],
  ['Explosives', [
    ['fire the AT4 rocket launcher. It hits as hard as a block of C4: trucks, boats, helicopters, walls, men', 'Fifth slot, FIRE', '5, LMB'],
    ['aim it at the white dot or over its sights. The range is allowed for', 'Aim button', 'RMB'],
    ['push a fresh round into it. You bring ten, and supply crates hold more', 'Round arrow', 'R'],
    ['knock down whoever stands close behind you with its backblast. The whole base hears it'],
    ['throw a frag grenade', 'Its slot, hold FIRE', 'F'],
    ['hide behind a smoke grenade: a thick cloud for most of a minute, that nobody sees through', 'Its slot, hold FIRE', '7'],
    ['blind a room with a flashbang. It never blinds you, and does nothing through a wall', 'Its slot, hold FIRE', '8'],
    ['stick C4 to anything: a wall, a tree, a passing truck, a man', 'PLANT', '9 then LMB'],
    ['throw C4 from a distance', 'Hold PLANT', '9, hold LMB'],
    ['set off all your C4 at once, from anywhere, once the drone is put away', 'DETONATE', 'K'],
    ['blow a crater with C4 or an AT4, in earth, concrete or a ground floor: nearly two metres deep, enough to crouch in out of sight, and always walked out of. Every other explosion leaves its own: mortar rounds, the drone, a vehicle or a generator going up. A frag grenade makes a small one'],
    ['blow a hole in a wall or a roof and make your own way in: boulders, fallen logs, signs and fences go to pieces too. Under water, and in the side of a ship, plating is only dented'],
    ['bring down houses, towers and trees'],
    ['change your mind about a throw', 'Aim button', 'RMB'],
  ]],
  ['Health and supplies', [
    ['get back to full health with a bandage, whatever you have in hand', 'Tap the INJURED tag', 'U'],
    ['replace a broken armour plate in your vest', 'Tap the BROKEN PLATE tag', 'I'],
    ['rest at a bivouac or a friendly camp’s fire: healed and fully resupplied', 'Hold USE', 'Hold E'],
    ['open supply crates', 'Hold USE', 'Hold E'],
    ['cut your way through any chain-link fence: stand close and face it. It takes a few seconds and makes little noise. Step away to stop, and go on later where you left off. The hole stays open for Reaper 2, and for the guards', 'CUT', 'E'],
    ['pick up ammunition, AT4 rounds, frag grenades and boxes of C4', 'Walk over them'],
  ]],
  ['Reaper Two', [
    ['mark an enemy for him while aiming', 'MARK', 'T'],
    ['order the shot. His marked shot never misses', 'EXEC', 'T again'],
    ['drop two men at once: he marks one, you fire at the other'],
    ['call him off', '✕', 'Y'],
    ['drive a 4x4 while he fires the gun on its roof'],
    ['take him along in a boat or a helicopter. He gets in when you do'],
  ]],
  ['Eyes and drone', [
    ['turn on night vision, then thermal vision', 'Goggles button', 'L'],
    ['make the goggles darker or brighter', 'G− · G+', '[ · ]'],
    ['see body heat, running engines and lit lamps with thermal'],
    ['see every enemy near you on the minimap, each with a cone that shows where he looks and how far he would make you out. Crouch or lie down and the cones get shorter. Blue-green: calm. Yellow: searching. Red: fighting. Walls are not drawn in'],
    ['mark an enemy on the big map just by aiming at him'],
    ['fly a drone over a base. Every enemy it sees is marked for you', 'Drone button', 'N'],
    ['bring the drone back. You lose its picture as soon as you are shot at or a fight starts near you. Your own mortars and ambushes do not count', 'RECALL', 'N'],
    ['lose the drone by flying it right up to a guard: he hears it and shoots it down. Pull away in time and he does not'],
    ['call mortars on the drone’s red circle, away from yourself. Let go early to call it off', 'Hold AIR SUPPORT 2 s', 'Hold G 2 s'],
    ['send three of BANDIT’s soldiers to attack the drone’s green circle. They come on foot, fight for half a minute and leave', 'Hold AMBUSH 2 s', 'Hold T 2 s'],
    ['slip in while they fight: the guards turn on them and not on you, as long as you stay out of sight'],
    ['tell them apart from the drone: green boxes are BANDIT’s men, red ones the enemy'],
    ['set the drone off like a big charge, right where it is. A short touch does nothing', 'Hold EXPLODE ½ s', 'Hold X ½ s'],
    ['cut a base’s power without blowing the generator: fly close to one', 'EMP', 'E'],
  ]],
  ['Getting around', [
    ['sprint in any direction as long as you like, you never tire', 'Push past the ring', 'Shift'],
    ['jump, vault walls and climb onto ledges', '▲', 'Space'],
    ['climb ladders and towers', 'Walk into the ladder'],
    ['airdrop almost anywhere, even onto a roof, when you are not in a fight: a helicopter flies you in and you jump', 'Hold a spot on the map 1 s'],
    ['let the parachute bring you down right on the spot you chose, or steer, dive and brake yourself', 'Left thumb', 'A D · W · S'],
    ['call for a motorbike, a 4x4, a boat or a helicopter', '⋯', 'B · P · O · H'],
    ['drive any parked 4x4 at a base, a village or a friendly camp', 'USE', 'E'],
    ['run enemies over'],
  ]],
  ['Water', [
    ['swim, and dive for as long as you like', '▼ dives', 'C dives'],
    ['fire the pistol from the water, afloat or under it. It comes to hand by itself'],
    ['aim and fire any of your guns while you steer the boat', 'Aim button, FIRE', 'RMB, LMB'],
    ['watch for enemy patrol boats round the island, two men in each'],
    ['take a patrol boat once its crew is gone: swim up to it', 'USE', 'E'],
    ['swim safely past sea mines. A boat sets them off'],
    ['step out of a boat straight onto a landing', 'USE', 'E'],
    ['reach the oil rigs by boat or by swimming, then climb a ladder from one of seven landings. There is no airdrop there until you hold them'],
    ['board the supply ship by boat or by swimming: two ladders go up her stern. The charges in her engine room run on one clock of 45 seconds, so know your way out before you set the last one'],
  ]],
  ['Flying', [
    ['lift off, climb and come down', '▲ · ▼', 'Space · C'],
    ['steal the enemy’s attack helicopter from its pad', 'USE', 'E'],
    ['fly home from the oil rigs: a helicopter stands on the roof of the crew quarters, up a ladder on their west side', 'USE', 'E'],
    ['fire the helicopter’s gun. A round within three metres of a man is enough to kill him', 'FIRE', 'LMB'],
    ['jump out in mid-air and open your parachute', 'USE, then ▲', 'E, then Space'],
    ['hide from missiles by flying low, behind the hills'],
  ]],
  ['Missions', [
    ['do the missions in any order: pick a site on the map', 'Tap the minimap', 'M'],
    ['show or hide the list of missions beside the open map', 'MISSIONS', 'Click MISSIONS'],
    ['read what there is to do at a site', 'OBJECTIVES', 'J'],
    ['look for the small orange light: it marks the exact thing to use'],
    ['tell from the map if an objective is on another floor: a ring with an arrow up or down'],
    ['download files from a computer. That marks every guard at the base', 'Hold USE', 'Hold E'],
    ['free prisoners by cutting the padlock', 'Hold USE', 'Hold E'],
    ['put tracker beacons on enemy cargo', 'Hold USE', 'Hold E'],
    ['set a timed charge on a target, or use your own C4 on it', 'Hold USE', 'Hold E'],
    ['at Redwater Copper Mine, stay close to the crusher: while it runs, footsteps and suppressed shots do not carry far'],
    ['get down into Redwater Copper Mine by the haul road, the ladders from step to step, or the conveyor'],
    ['get into the bunker at Hollow Point four ways: the ramp, the stairs in the hut, the air shaft, or the door on the beach'],
    ['enter Nereid Station under the sea: dive below its landing stage off the west coast and open the hatch', 'Hold USE', 'Hold E'],
    ['reach the submarines at Saltreach Harbour through the divers’ tunnel under the boat shed'],
    ['slow down enemy reinforcements everywhere: destroy the transmitter at Ridgeway Relay'],
    ['ground the enemy’s helicopters: burn the fuel at Murkwater'],
    ['make the sky safe to fly: destroy the missile launcher at Fort Copper Ridge'],
    ['take a finished site again: once you are far away its guards are back. The sites at sea start over when you pick them on the map'],
    ['die without losing progress. What you have done stays done'],
  ]],
  ['Your game', [
    ['change the difficulty, the weather and the time of day', 'Settings'],
    ['read what the guards shout, with subtitles', 'Settings'],
    TOUCH ? ['turn aim assist and vibration on or off', 'Settings'] : null,
    ['replay the tutorial', 'Controls'],
  ].filter(Boolean)],
];

export function manualHTML() {
  const row = ([what, t, k]) => { const how = TOUCH ? t : k || t; return `<li><p><span>You can</span> ${what}.</p>${how ? `<b>${how}</b>` : ''}</li>`; };
  return `<div class="man-nav">${MANUAL.map(([name], i) => `<button data-man="${i}">${name}</button>`).join('')}</div>`
    + MANUAL.map(([name, rows], i) => `<section data-chapter="${i}"><h4>${name}</h4><ul>${rows.map(row).join('')}</ul></section>`).join('');
}
// the row of chapters on top: a tap goes to that one
export function setupManual(el, scroller) {
  el.innerHTML = manualHTML(); const nav = el.querySelector('.man-nav');
  for (const b of nav.children) b.addEventListener('click', () => {
    const s = el.querySelector(`[data-chapter="${b.dataset.man}"]`), k = scroller.getBoundingClientRect(), z = k.height / scroller.offsetHeight || 1;
    scroller.scrollTop += (s.getBoundingClientRect().top - k.top) / z - nav.offsetHeight - 6;
  });
}
