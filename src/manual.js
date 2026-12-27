// The field manual, in the pause menu: everything the player can do, each as "You can ...", with how it is done beside it.
// Only what the game really does: whatever is added to it or taken out of it belongs in here too.
import { TOUCH } from './touch.js';

// [what, how on a touch screen, how with a keyboard]; one `how` serves for both, none is needed where the words say it
const MANUAL = [
  ['Stay unseen', [
    ['crouch or lie flat, to be harder to see and hear', '▼', 'C · X'],
    ['all but disappear by lying still in long grass'],
    ['lure a guard away from the others with a bullet casing. You never run out', 'Last slot, hold FIRE', '9, hold LMB'],
    ['drag a body out of sight before somebody finds it', 'GRAB', 'G'],
    ['shoot out floodlights and ceiling lights, and work in the dark'],
    ['cut the power of a whole base at its generator: no lights, and no alarm', 'Hold USE', 'Hold E'],
    ['shoot the generator to pieces, so nobody can switch it back on'],
    ['shoot the siren off its pole: no alarm, no reinforcements'],
    ['slip in through the gap in a base’s wall. The briefing says which side it is on', 'OBJECTIVES', 'J'],
    ['use the rain: guards hear and see less in it'],
    ['shake off the men hunting you: get out of sight and keep moving, or dive deep'],
    ['be tracked by your boot prints in the snow, so choose your way in'],
  ]],
  ['Up close', [
    ['kill a guard quietly with the knife', 'KNIFE', 'Middle mouse'],
    ['grab an unaware guard from behind and walk him away alive', 'DRAG', 'G'],
    ['knock him out once he is out of sight', 'KNOCK OUT', 'G again'],
  ]],
  ['Shooting', [
    ['aim down the sights', 'Aim button', 'RMB'],
    ['switch between the MK18, MP7, MK14 and M9', 'Tap a slot', '1 – 4'],
    ['swing the MK18’s magnifier in and out', '2×', 'V'],
    ['reach far targets with the MK14’s scope', 'Third slot', '3'],
    ['fire single shots or full auto', '⋯ Fire mode', 'Z'],
    TOUCH ? ['fire one exact round while aiming', 'Tap the right side'] : ['lean round a corner while aiming', 'Q · E'],
    ['look over your other shoulder', '⋯ Shoulder', 'Q'],
    ['lie flat, or rest the gun on a wall, for less recoil'],
    ['shoot through wood, tin and tents. Stone and concrete stop a round'],
    ['shoot the driver of a truck through its window'],
  ]],
  ['Grenades and C4', [
    ['throw a frag grenade', 'Its slot, hold FIRE', 'F'],
    ['hide behind a smoke grenade', 'Its slot, hold FIRE', '6'],
    ['blind a room with a flashbang. It never blinds you', 'Its slot, hold FIRE', '7'],
    ['stick C4 to anything: a wall, a tree, a passing truck, a man', 'PLANT', '8 then LMB'],
    ['throw C4 from a distance', 'Hold PLANT', '8, hold LMB'],
    ['set off all your C4 at once, from anywhere', 'DETONATE', 'K'],
    ['blow a hole in a wall and make your own way in'],
    ['bring down houses, towers and trees'],
    ['change your mind about a throw', 'Aim button', 'RMB'],
  ]],
  ['Health and supplies', [
    ['get back to full health with a bandage, whatever you have in hand', 'Tap the INJURED tag', 'U'],
    ['replace a broken armour plate in your vest', 'Tap the BROKEN PLATE tag', 'I'],
    ['rest at a bivouac or a friendly camp’s fire: healed and fully resupplied', 'Hold USE', 'Hold E'],
    ['open supply crates', 'Hold USE', 'Hold E'],
    ['pick up ammunition, grenades and boxes of C4', 'Walk over them'],
  ]],
  ['Reaper Two', [
    ['mark an enemy for him while aiming', 'MARK', 'T'],
    ['order the shot. His marked shot never misses', 'EXEC', 'T again'],
    ['drop two men at once: he marks one, you fire at the other'],
    ['call him off', '✕', 'Y'],
    ['drive a 4x4 while he fires the gun on its roof'],
  ]],
  ['Eyes and drone', [
    ['turn on night vision, then thermal vision', 'Goggles button', 'L'],
    ['make the goggles darker or brighter', 'G− · G+', '[ · ]'],
    ['see body heat, running engines and lit lamps with thermal'],
    ['mark an enemy on the map just by aiming at him'],
    ['fly a drone over a base. Every enemy it sees is marked for you', 'Drone button', 'N'],
    ['call mortars on the drone’s red circle, and let go early to call it off', 'Hold AIR SUPPORT', 'Hold G'],
    ['set the drone off like a big charge, right where it is', 'EXPLODE', 'X'],
    ['cut a base’s power without blowing the generator: fly close to one', 'EMP', 'E'],
  ]],
  ['Getting around', [
    ['sprint as long as you like, you never tire', 'Push past the ring', 'Shift'],
    ['jump, vault walls and climb onto ledges', '▲', 'Space'],
    ['climb ladders and towers', 'Walk into the ladder'],
    ['airdrop almost anywhere, even onto a roof, when you are not in a fight', 'Hold a spot on the map 1 s'],
    ['steer the parachute, dive with it, or brake', 'Left thumb', 'A D · W · S'],
    ['call for a motorbike, a 4x4, a boat or a helicopter', '⋯', 'B · P · O · H'],
    ['hide under a wooden crate and shuffle along with it. Still, it is only a crate; seen to move, somebody comes to look. Fire or aim to throw it off', '⋯ Box', '0'],
    ['drive any parked 4x4 at a base, a village or a friendly camp', 'USE', 'E'],
    ['run enemies over'],
    ['swim, and dive for as long as you like', '▼ dives', 'C dives'],
    ['fire the pistol from the water, afloat or under it. It comes to hand by itself'],
    ['swim safely past sea mines. A boat sets them off'],
    ['reach the oil rigs by boat or by swimming, then climb a ladder from one of seven landings'],
    ['fly home from them: a helicopter stands on the roof of the crew quarters, up a ladder on their west side', 'USE', 'E'],
    ['step out of a boat straight onto a landing', 'USE', 'E'],
  ]],
  ['Flying', [
    ['steal the enemy’s attack helicopter from its pad', 'USE', 'E'],
    ['fire the helicopter’s gun', 'FIRE', 'LMB'],
    ['jump out in mid-air and open your parachute', 'USE, then ▲', 'E, then Space'],
    ['hide from missiles by flying low, behind the hills'],
  ]],
  ['Missions', [
    ['do the missions in any order: pick a site on the map', 'Tap the minimap', 'M'],
    ['read what there is to do at a site', 'OBJECTIVES', 'J'],
    ['download files from a computer. That marks every guard at the base', 'Hold USE', 'Hold E'],
    ['free prisoners by cutting the padlock', 'Hold USE', 'Hold E'],
    ['set a timed charge on a target, or use your own C4 on it', 'Hold USE', 'Hold E'],
    ['slow down enemy reinforcements everywhere: destroy the transmitter at Ridgeway Relay'],
    ['ground the enemy’s helicopters: burn the fuel at Murkwater'],
    ['make the sky safe to fly: destroy the missile launcher at Fort Copper Ridge'],
    ['play a finished mission again, from the map'],
    ['die without losing progress. What you have done stays done'],
  ]],
  ['Your game', [
    ['change the difficulty, the weather and the time of day', 'Settings'],
    ['replay the tutorial', 'Controls'],
  ]],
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
