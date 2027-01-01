# REAPER

A single-player, open-world tactical stealth shooter in the browser. Operation NOX: a private
military company, Corvane, is selling stolen binary chemical shells to a foreign agent on an uninhabited 1.1 km
island. A special forces team of four was sent to stop the sale and walked into an ambush; two are left, cut
off, with the job still to do. The story is in `src/story.js`, the radio traffic that goes with it in `src/radio.js`. You are Reaper One. With Reaper Two at your shoulder you work inland
through fifteen Corvane sites in any order you like: all of them are on the map, and you activate whichever mission
you want next (`src/missions.js`). What you do at a site counts whether it is active or not. You start outside the site of the
active mission, and if you are killed you
come to a short way off, out of reach, with everything done so far kept. Soldiers only ever fight you.

What you do at one site changes the next: hacking a terminal marks its garrison on the map, taking
the relay down at Ridgeway makes reinforcements slow to come, and burning the fuel at Murkwater keeps
Corvane's helicopters on the ground.

## Your teammate

Reaper Two stays a few metres behind you, takes your stance in his own time, follows through
buildings, over walls and up ladders, and rides with you. The enemy never notices him. Aim at a man and press
**T** (MARK on a touch screen): he takes aim and holds. Press it again (EXEC), or fire a round
yourself, and that man is dead, whoever he is. **Y** (✕) clears the mark. He never
gives you away: unless you order it, he holds his fire until an enemy who sees you shoots at you, and stops again
when nobody has for eight seconds. In such a fight he uses his MK18, and then he can miss.

## Realism

- **Ballistics**: every round is a projectile with its own muzzle velocity. It takes time to arrive, drops
  as it flies, and loses energy with range. Lead moving targets, and dial the sight in for range
  (PageUp / PageDown on the M4A1 and MK14). The crack of a near miss, and the report of a distant shot,
  arrive at the speed of sound.
- **Armour and wounds**: a plate carrier stops most of a round to the chest and cracks as it does.
  Whatever gets through is put right by a bandage: tap the INJURED tag (or U).
  Swap in spare plates with the BROKEN PLATE tag (or I). Plates cover the torso only: a leg hit does less damage but gets
  through. A nearby blast leaves you dazed
  and deafened for a few seconds. The fallen leave blood on the ground, and guards who find it search.
- **Loadout**: one primary (chosen in Settings, or swapped at a bivouac) and a sidearm. Pick up an
  enemy's weapon to swap. Each calibre has its own ammo (5.56, 4.6, 7.62 and 9 mm).
  Changing a magazine early keeps a round in the chamber. Z switches between semi and full auto.
- **No stamina**: sprint, swim and climb flat out for as long as you like.
- **Aim**: the sights hold where you point them. Rest the rifle on a wall or sandbag (the kit row shows RESTED) to steady it and soften recoil.
  The last three rounds in each rifle magazine are tracers.
- **Enemies** react to rounds snapping past them: they take cover, shoot worse, and put suppressive
  fire on your last known position. They lead moving targets, and can only guess where a long, quiet
  shot came from. Prone in long grass you are very hard to spot.
- **Day and night cycle** (Settings, Time of day; a day lasts 20 minutes), and an **Immersive HUD** with no markers, alerts or
  enemy icons, where the ammo counter only tells you how full the magazine feels. At night an alarm
  sends parachute flares up over the base, lighting the ground for half a minute.
- **Realistic difficulty**: sharper, quicker enemies, and both sides go down in a few hits.
- **Reflex**: the moment a guard spots you, time slows to a crawl for five seconds and the view swings onto him. You aim and
  fire at your own speed; if he drops before he gets his shout out, no alarm. Three times in a row, then two minutes to
  recover (the eye beside the clock). It never comes once a fight is on.
- **Ways in**: every base has a breach in its wall (a cut fence, a collapsed section), and a line of
  boulders leading up to it from the trees, placed so they hide you from the posts; another blind side
  has sparser cover, and the gates face open ground. The base briefing (J) says which side. Any chain-link
  fence, round a base or inside one, can be cut open with wire cutters (E close to it, Cut on a phone).
- **Rounds go through thin cover**: plank walls and barns, wooden tower railings and decks, tents and
  tin, losing punch on the way (a DMR even gets through a log wall). Stone, brick, adobe, concrete,
  Hesco, rock and vehicles stop them: pick your cover accordingly.
- **Shoot out the lights**: every floodlight head, ceiling tube and bulb, guard's weapon light and
  helicopter searchlight can be shot out (or blown out by a blast), and stays dark. Guards close by
  hear the glass go.
- **Losing them**: break line of sight and get away, and a guard stops shooting and searches the last place he
  saw you: after 8 s if you are under 20 m off, down to 2.5 s past 100 m. Riflemen can't see or shoot past
  about 125 m; only marksmen with a scope reach further. The minimap shows
  every enemy with his cone of vision, as long and as wide as he makes you out just then (shorter when you crouch,
  lie down or are in the dark); one who fires gets a ring round him for a few seconds.
- **Water makes noise**: a splash going in, sloshing steps and strokes in it, which guards close by can hear.
- **Cut the power**: every base has one power plant, a big trailer genset with an exhaust stack. Hold E (USE) at it and its floodlights, ceiling lights and lit rooms go
  dark. The guards call it out and turn wary, and the nearest man on his feet goes to the generator; after
  some work there the power comes back, unless he never gets there. Or shoot it: one round into the housing
  and it blows apart, and that base stays dark for good (the bang brings the guards). The drone's feed marks
  the generator of the base it is over.
- **Heat in the thermal sight**: besides the men, a running generator's engine and exhaust stack, every lit
  floodlight head, ceiling tube and bulb glow white-hot. Cut the power and they go cold (a generator cools
  off over a minute or so); shot out or blown up, cold at once.
- **Tracks in the snow**: crossing open snow leaves boot prints that last about four minutes. A calm guard
  who comes across fresh ones calls it in and follows the trail to where it ends; at night he only sees them
  close, or in his weapon light. Floors, decks and water leave none.
- **Lure dart pistol** holds ten darts, with no spares issued: about every other enemy carries a few to pick up. It is dark blue, never to be mistaken for a real pistol. It fires with a quiet puff of air: a real [air rifle](https://freesound.org/s/466310/) and the plunger of a [toy dart gun](https://freesound.org/s/535754/), both CC0 (`scripts/cut_dart.py`). Copying files is a real [fingertip on a phone screen](https://freesound.org/s/469297/), CC0 (`scripts/cut_taps.py`). The demolition charge is a real [electronic timer](https://freesound.org/s/536421/), [keypad](https://freesound.org/s/444392/), [detonator switch](https://freesound.org/s/418329/) and [velcro pouch](https://freesound.org/s/536231/), CC0 (`scripts/cut_charge.py`).
- **The assault boat** sounds of a real [outboard at speed](https://freesound.org/s/637744/), [outboards in low gear](https://freesound.org/s/454201/) and a [bow breaking through water](https://freesound.org/s/690162/), all CC0 (`scripts/cut_boat.py`).
- **The plate carrier** opens with a real [pull of velcro](https://freesound.org/s/536231/), CC0 (`scripts/cut_velcro.py`).
- **Bandages** are wound on to a real recording of [cloth being wrapped](https://freesound.org/s/718668/), CC0 (`scripts/cut_wrap.py`).
- **CGV Shrike's engines** are a real [ferry's engine room](https://freesound.org/s/74915/), CC0 (`scripts/cut_ship.py`).
- **Prisoners' hands** are tied with a real [zip tie](https://freesound.org/s/730952/), CC0 (`scripts/cut_zip.py`).
- **Drinking and eating**: [water drunk](https://freesound.org/s/56270/), [water poured](https://freesound.org/s/508178/), [a tin opened](https://freesound.org/s/717072/) and [a spoon](https://freesound.org/s/235573/), all CC0 (`scripts/cut_supplies.py`).
- **The dog** barks and growls with the voice of real Malinois: [barking and yelping](https://freesound.org/s/827541/), [growling in play](https://freesound.org/s/823544/). All CC0 (`scripts/cut_dog.py`).
- **Padlocks** are cut with real [bolt cutters on a lock and chain](https://freesound.org/s/540187/), a [bolt cutter](https://freesound.org/s/513944/) and a [large bolt cutter](https://freesound.org/s/516591/), all CC0 (`scripts/cut_lock.py`).
- **Men hit** cry out in one of three real voices, all CC0: [MrFossy](https://freesound.org/people/MrFossy/packs/30826/), [SnowFightStudios](https://freesound.org/s/643670/) and [micahlg](https://freesound.org/people/micahlg/packs/23282/) (`scripts/cut_pain.py`).
- **Screens**: the loading picture is a photograph of the game itself, and the start screen and the opening are filmed live on the island (`src/stage.js`, `src/opening.js`). Lettering: [Archivo](https://github.com/Omnibus-Type/Archivo) and [Barlow](https://github.com/jpt/barlow), SIL Open Font License (`public/ui`).
- **Vibration** on phones: a tick for each shot, a thump when hit, a rumble for a blast close by.
- Your kit (ammo, weapons unlocked, medical supplies) is saved with the campaign.

Built with [three.js](https://threejs.org/), [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT) and [Vite](https://vite.dev/). Every model and
texture is generated in code. The sounds in `public/sfx` are CC0 or public-domain recordings, but for one named below: the
Free Firearm Sound Library (the enemy's guns: `scripts/cut_guns.py`), suppressed shots from freesound.org for the player's (areniporgen's [MP7](https://freesound.org/s/732250/) and [P226](https://freesound.org/s/828790/), qubodup's [army](https://freesound.org/s/184360/) [snipers](https://freesound.org/s/182815/): `scripts/cut_player_guns.py`), Kenney's Impact Sounds and OpenGameArt foley for the weapons; a civil
defence siren from Wikimedia Commons; Rubberduck's
[75 CC0 breaking SFX](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) for lamps shot out; and, for the ambience, OpenGameArt's
[park ambiences](https://opengameart.org/content/park-ambiences) (wind, birds, river and frogs) and
Wolfgang_'s [Crickets Ambient Noise](https://opengameart.org/content/crickets-ambient-noise-loopable),
trimmed, filtered and looped. One is not CC0: the diver's breathing is cut from
[Laitesukellus, kuplat / Scuba diving](https://freesound.org/s/349215/) by YleArkisto (Finnish Broadcasting Company), taped under the Baltic Sea in
1982, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (`scripts/cut_dive.py`).

## Looks

Ground, rock, bark, buildings, trees, ferns and grass are made from photographed surfaces and plants by
[Poly Haven](https://polyhaven.com), all CC0, baked down to about 7 MB by `scripts/bake_surfaces.py` and
`scripts/bake_plants.py` (`public/surf`). Materials share two texture arrays (`src/surface.js`); the plants share
one sheet (`src/flora.js`), the clouds are from photographed skies (`scripts/bake_sky.py`), the animals wear
layers of photographed fibre (`src/beasts.js`), and distant trees are pictures of the near ones taken at load. The Performance
preset loads the surfaces at half size and leaves out the finishing pass.
Phones read the same pictures in their graphics chip's own form, ASTC (`scripts/bake_astc.py`, to be run again after any of the
sheets changes): a ninth of the memory.
The moon is NASA's own map of it, from the [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720) (public domain; `scripts/bake_moon.py`).

One sees right across the island: within about 250 m everything is drawn in full, and beyond that each 80 m square of land is one plain,
untextured lump of ground, trees and buildings, all of them drawn in two calls (`src/horizon.js`). A scope brings back the real thing where it points.

The water's waves are one small picture of some seventy waves, laid down four times at sizes and angles that never line up (`src/ripples.js`).
The Ironwake oil field, three rigs in the sea off the north-west coast, is in `src/oilrig.js` (the layout) and `src/rigparts.js` (its models).

## Running

```sh
npm install
npm run dev      # dev server with hot reload
npm run build    # production build into dist/
npm run preview  # serve the production build
```

## Controls

PlayStation (DualShock 4, DualSense) and Xbox controllers work in Chrome and Edge, and on phones (a Razer Kishi and the like, which also clears the touch buttons off the screen): connect one and press any button, and the prompts, the Controls page, the
field manual and the tutorial name its buttons. The keyboard or mouse takes over again as soon as it is touched. `src/pad.js` plays the pad, `src/padkeys.js` holds
what the buttons are called; a new key needs a button in `bind` (pad.js), its name in `KEYS` and its manual line in `HOW` (padkeys.js).

| Key | Action |
| --- | --- |
| WASD / Mouse | move / look |
| 1–4 / 5–7 / 8 / 9 | guns / grenades / C4 / spent case |
| U / I | apply a bandage when injured / replace a broken plate (tap, or hold) |
| Z | fire selector (semi / full auto) |
| PageUp / PageDown | sight zero for range (rifle and DMR) |
| L | night vision / thermal / off |
| LMB / RMB | fire or use item / aim (Q and E lean, Shift steadies) |
| Space / Shift | jump, vault, climb / sprint |
| C / X | crouch / prone |
| Middle mouse | from behind an unaware enemy: hold him up, tie his hands, put him face down · face to face: knife |
| E at a fence | cut a way through the chain-link |
| G | interrogate an unaware enemy from behind; near a body: drag it (G again to let go) |
| W / S on a ladder | climb up / down (Shift hurries, Space lets go) |
| 6 (coin) | hold LMB to aim and release to throw; the sound lures enemies |
| E | drive; hold to plant a charge, hack or rest |
| F | frag grenade: hold to aim, release to throw (right click cancels) |
| T | mark an enemy |
| N / V | recon drone / suppressor |
| R, 1-9 and 0, wheel | reload, switch slot |
| B / P / O / H | motorbike / 4x4 / boat / helicopter brought to you |
| M | map and missions (click a site: its mission; wheel: zoom) |
| Esc | pause and settings |

## Phones and tablets

On a touch screen the game shows its own controls (turn the device sideways):

| Control | Action |
| --- | --- |
| Left thumb, anywhere on the left | move; push out past the ring to sprint |
| Right thumb, anywhere on the right | look |
| Fire (big button) | hold to fire; drag it to aim while firing |
| Aim / Reload / Frag | sights on and off / reload / hold to aim a grenade, release to throw |
| ▲ / ▼ | jump, vault, climb / crouch (hold for prone) |
| Use | pick up, drive, hold to open (lights up when there is something to use) |
| Hold up, Knife, Grab | appear when an enemy or a body is in reach |
| Cut | appears at a chain-link fence: wire cutters open a way through |
| Hotbar, minimap, objective | tap a slot to switch, the minimap for the map (tap a site to activate its mission, pinch to zoom, drag to move, tap the map to close), the objective for the briefing |
| ⋯ | drone, night vision, mark, motorbike, 4x4, boat, helicopter, suppressor, fire mode, prone, shoulder, sight zero, next base, briefing |

The aim assist makes up for thumbs on a small screen. Raise the sights near an enemy and the view goes onto him
and stays locked on as he moves, chest to head, recoil and shaky thumbs included; swipe away from him to let go.
Firing from the hip gets a softer version of it. Turn it off under Settings, Aim.

Add `?touch=1` to the URL to try the touch controls on a
desktop, or `?touch=0` to turn them off.

## Publishing on GitHub Pages

The build uses relative paths, so `dist/` works from any sub-folder. `.github/workflows/pages.yml` builds
and publishes on every push to `main`: in the repository, open Settings > Pages and set Source to
"GitHub Actions".

## Saving

The campaign (island seed, sites cleared, single objectives done, totals) is kept in `localStorage` as `reaper-save`.

## Code map

| File | Responsibility |
| --- | --- |
| `src/main.js` | game loop, input, settings, day and night cycle, death and victory screens |
| `src/weapons.js` | weapons, calibres, medical items, projectile ballistics |
| `src/campaign.js` | garrisons, alarms, reinforcements, objectives, grenades, vehicles, save |
| `src/operator.js` | the operators made in Blender (`scripts/blender/`): player, Reaper 2, diver, enemies, commander |
| `src/soldier.js` | enemy AI and difficulty numbers (`DIFFICULTY`) |
| `src/nav.js` | pathfinding inside bases |
| `src/bases.js` / `src/props.js` | base layouts / military models |
| `src/hardware.js` / `src/yardworks.js` | tanks, masts, radar, missiles, desks, sandbags / towers, walls, crates, timber |
| `src/world.js` | biomes, terrain, locations, roads |
| `src/player.js` | movement, camera, loadout, wounds, aim sway, combat |
| `src/vehicle.js` | motorbike and armoured 4x4 |
| `src/recon.js` | drone, marking, compass |
| `src/manual.js` | the field manual in the pause menu: everything the player can do. Keep it in step with the game |
| `src/perf.js` | Frame-rate guard: 120 frames a second where the phone holds that, otherwise an even 60; gives up view distance, grass and small detail to stay there, a tenth of the sharpness when 60 is missed and a fifth under 40 |
| `src/carry.js` | What the corners of a triangle hand on to its pixels: as little as can be, the rest is worked out there |
| `src/look.js` | Another way to draw, straight onto the screen, only with `?direct` in the address: slower on the Pixel 10, kept to measure against `src/post.js` |
| `src/bench.js` | The measuring page, only from `?bench` in the address: where a frame's time goes on that device |
