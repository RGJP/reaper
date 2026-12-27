// The story: Operation NOX. A private army is selling stolen binary chemical shells to a foreign agent; a team of four went in
// to stop the sale, was ambushed, and two of them are left. One operation, fourteen sites, taken in whatever order the player
// likes. So no text here may count on another site being done or not: each stands by itself. CHAIN is only the order they are
// listed in; its first is the mission a new campaign starts with.
// What the text promises the game does: hacking a terminal marks the garrison on the map, the relay going down slows their
// reinforcements, burning the fuel keeps their helicopters on the ground, and the prisoners cut loose run for it. The numbers
// are those on the ground too: seven crates in every stack (props.js ammoPile), four stacks on the island, and as many
// people in a cage as `captives` says (three where it says nothing).
// How it is told: orders and reports, as a headquarters would write them. The chemistry stays out of it.

import { HOLLOW } from './hollow.js';
import { NEREID } from './nereid.js';

export const OP = 'OPERATION NOX';
export const HANDLER = 'ANVIL'; // the task force's operations centre

export const AIRBASE = 'Blackfrost Air Base'; // on the northern cape (airbase.js)
export const RIGS = 'Ironwake Oil Field'; // in the sea off the north-west coast (oilrig.js)
// The friendly forces on the island: Veyra, the nearest country, whose security team was taken last week. Two platoons, two
// temporary posts (outpost.js), one call sign on the radio; their mortars fire the player's air support (airsupport.js).
export const BANDIT = 'BANDIT';

export const CHAIN = [
  'Amberleaf Checkpoint', 'Ridgeway Relay', 'Station Whiteout', 'Glacier Outpost', 'Fort Copper Ridge',
  'Timberline Depot', 'Camp Halberd', 'Murkwater Fuel Depot', 'Dustline Airfield',
  AIRBASE, RIGS, HOLLOW, NEREID,
  'Saltreach Harbour',
];

export const INTRO = {
  tag: `${OP} // FRAGO 2 // KESTREL ISLAND // H+31`,
  title: 'Change of Mission',
  body: [
    `<b>Background.</b> Corvane Group is a private military company. Kestrel Island has been uninhabited for decades; all that was left on it were empty farms and cabins. Two years ago Corvane moved in, unannounced, and built bases, an airstrip and air defences to train its people out of sight. There are no civilians on the island. Five weeks ago it took delivery of fifty-six 155 mm binary nerve agent shells, a Cold War type named Nightjar, stolen in transit to a disposal site. Corvane is selling them for forty million dollars to a foreign intelligence officer we track as SALTMARSH.`,
    `<b>What happened.</b> Reaper, a GBTF Tier One fireteam of 4 operators, went ashore to put eyes on the handover at Timberline Depot, confirm the shells and stop the sale. Corvane knew you were coming. The team walked into a prepared ambush 400 metres short of the objective. Reaper Three, Sergeant First Class Marcus Hale, and Reaper Four, Staff Sergeant Owen Whitlock, were killed in action. You and Reaper Two broke contact and went to ground on the west coast. That was thirty-one hours ago.`,
    `<b>Extraction.</b> The aircraft sent for you was tracked by a surface-to-air missile system at Fort Copper Ridge and had to turn back. Nothing flies to Kestrel while that launcher works, and since the ambush the west coast is watched too closely for a boat.`,
    `<b>Friendly forces.</b> You are no longer alone. Kestrel lies in Veyran waters, and Veyra has decided to take it back. Two nights ago two platoons of its security force came ashore from small boats on the far east and south coasts, where Corvane has nothing. They hold two temporary posts, BANDIT CP 1 and BANDIT CP 2, marked in green on your map. They are too few to attack Corvane's sites, but they have a bunk, a hot meal, ammunition, vehicles and mortars, and all of it is yours. Corvane knows they are somewhere out there and sends small patrols to find them. If one does while you are there, lend a hand.`,
    `<b>The sea.</b> Since those landings Corvane keeps armed inflatables going round the island, two men in each, a short way off the beaches. They cut the engine now and then to watch the shore. Near the water stay low, or go under it.`,
    `<b>Mission.</b> The ambush ended the handover before any money was paid. The shells are still on the island, split over four sites. Satellite passes have fixed fourteen Corvane sites in all, and every one of them is on your map. The order is yours to choose. You are the only force on the island that can take them. Reaper One and Reaper Two will locate and destroy all fifty-six shells, take down the air defence, and eliminate those running the sale. Corvane is also holding the security team Veyra landed last week to find out what was happening here. Free them where you find them. Extraction follows once the airspace is open and the count is closed.`,
    `<b>Reaper Two</b> is on your shoulder with a suppressed MK18. Mark a man and Two holds on him until you give the word or fire yourself. If it goes loud, he fights alongside you.`,
  ],
  sign: `${HANDLER}: They think you are dead or running. Use that for as long as it lasts.`,
};

// The opening, told before a new campaign (opening.js): a picture of the island (stage.js openingShot; none: a black screen
// and the fight heard from far off) and a few lines over it.
export const OPENING = [
  { shot: 'island', tag: 'Kestrel Island', lines: ['Deserted. The last people left decades ago, and nobody had a reason to come back.', 'Two years ago a private army moved in, built its bases and told no one.'] },
  { shot: 'camp', tag: 'Corvane Group', lines: ['Former soldiers from a dozen armies. Most were thrown out of the last one.', 'They came here to train where nobody would see, for wars no government will put its name to.'] },
  { shot: 'shells', tag: 'Nightjar', lines: ['Five weeks ago Corvane brought in fifty-six artillery shells, stolen on their way to be destroyed.', 'Nightjar is a Cold War design. Each shell holds two chemicals, kept apart until it is fired. In flight they become nerve agent.'] },
  { shot: 'crate', lines: ['It has no colour and no smell. One shell over a crowded street would kill hundreds. Fifty-six would empty a city.', 'Last week Veyra, the nearest country, sent a security team to find out what was happening here. None of them came back.'] },
  { shot: 'deal', tag: 'The sale', lines: ['The buyer is a foreign intelligence officer. We know him only as SALTMARSH.', 'Forty million dollars, paid once he had seen the shells. The handover was set for this depot, after dark.'] },
  { shot: null, pace: 2.4, lines: ['Reaper, a GBTF Tier One fireteam of 4 operators, went ashore to stop it. Corvane knew they were coming.', 'Sergeant First Class Marcus Hale<span>Reaper Three. Killed in action.</span>', 'Staff Sergeant Owen Whitlock<span>Reaper Four. Killed in action.</span>'] },
  { shot: 'launcher', lines: ['The gunfire ended the sale. No money changed hands, and Corvane moved the shells before dawn.', 'The aircraft sent for the two survivors was tracked by this launcher and had to turn back.'] },
  { shot: 'overlook', tag: 'Thirty-one hours after the ambush', lines: ['Corvane still has the shells, and SALTMARSH still wants them. Two platoons from Veyra have slipped ashore to take the island back, but they are too few to do it alone.', 'You and Reaper Two must finish the mission. Destroy every shell before one leaves this island, and stop a chemical attack before it starts.'] },
];

// Per site: the briefing (tag, situation, the objectives with their label and reason, the operations centre's
// word), what clearing it changes elsewhere (gain), and the debrief, which is what it turned up. The count of shells is added by
// campaign.js.
export const SITES = {
  'Amberleaf Checkpoint': {
    tag: 'VEHICLE CHECKPOINT // WEST COAST',
    sit: 'A vehicle checkpoint on the coast road, manned round the clock by a squad or less. One tower. All traffic between the landing beach and the inland bases is searched here. Three men of the Veyran security team are held in a cage inside the compound. They were watching this road and were caught the morning after the ambush.',
    tasks: {
      rescue: ['Free the three detainees', 'Veyran security forces, sent to investigate the island. They saw the trucks move that night, and they are the only witnesses we have.'],
      hack: ['Download the vehicle log', 'Every vehicle through this checkpoint is logged with time, load and destination. It shows where the shells were taken.'],
    },
    word: 'Small post, thin manning. Watch a full patrol cycle before you move, and do not let them raise the alarm.',
    debrief: [
      'The detainees report two covered trucks and a security vehicle heading inland about ninety minutes after the ambush. The log matches: both trucks were waved through without a search on the authority of Commander Varga, who runs the island from Camp Halberd.',
      'The loads were split over four sites, so that one strike could not take all of them: Ridgeway Relay, Glacier Outpost, Timberline Depot and Dustline Airfield.',
    ],
  },
  'Ridgeway Relay': {
    tag: 'COMMUNICATIONS SITE // GREENWOOD HILLS',
    sit: 'A hilltop radio relay with an equipment shelter, masts and a main transmitter. All Corvane nets on the island run through it. Imagery shows seven crates inside the wire that were not there a week ago.',
    tasks: {
      hack: ['Copy the encryption keys', 'With the current key fill we can read Corvane\'s radio traffic in real time.'],
      relay: ['Destroy the transmitter', 'Only after the keys are copied. With the relay down their sites lose contact with each other, and their reaction force will be slow to respond to an alarm.'],
      ammo: ['Destroy the shells', 'Seven crates, fourteen shells. They are not live agent until fired, and an incendiary charge burns them where they stand. Stay upwind.'],
    },
    gain: 'With the transmitter down, Corvane\'s reaction force is about a minute later to any alarm on the island.',
    after: { relay: 'hack' },
    word: 'Keys first, transmitter second. If the mast drops before you have the fill, they rekey and we are deaf.',
    debrief: [
      'The shells at Ridgeway are burned and the transmitter is down. We are reading what is left of their traffic.',
      'They also know the exact minute our aircraft turned back. That came from the radar at Station Whiteout, which feeds the launcher at Fort Copper Ridge.',
    ],
  },
  'Station Whiteout': {
    tag: 'EARLY WARNING RADAR // FROSTPEAKS',
    sit: 'A former weather station above the snow line, now Corvane\'s early warning radar. It picks up aircraft long before they reach the coast and passes the track to the missile crew. Open ground on most approaches, long sight lines, two towers.',
    tasks: {
      radar: ['Destroy the radar', 'Without it the missile crew has to find aircraft with its own set, at much shorter range.'],
      hack: ['Download the radar and satellite logs', 'The site has the island\'s only satellite uplink. The logs will show who Corvane has been talking to.'],
    },
    word: 'You will leave tracks in the snow, and they will follow them. Pick your route in and assume you will need a different one out.',
    debrief: [
      'Early warning is down. The satellite logs show nine calls to one number abroad: the buyer, SALTMARSH. A cargo aircraft was booked into Dustline Airfield to collect him and the shells.',
      'We also know how they were waiting for you. Captain Daniel Reyes led the Veyran patrol that found the shells. He radioed what he had seen, and that report is what sent you here. He was captured six hours before you landed, and Corvane used his radio to set the ambush. He did not sell you out. They took him to Glacier Outpost.',
    ],
  },
  'Glacier Outpost': {
    captives: 1, // Captain Reyes, and nobody else
    tag: 'OBSERVATION POST // NORTHERN PASS',
    sit: 'A hardened observation post on the only road through the mountains. T-wall perimeter, bunker, two towers. Captain Daniel Reyes, who led the Veyran patrol that found the shells, is held here alone, well away from anyone he could talk to. One lot of shells is waiting for transport.',
    tasks: {
      rescue: ['Free Captain Reyes', 'He tracked the consignment for three days before they caught him. He knows where the crates were sent, and we owe him a way out.'],
      ammo: ['Destroy the shells', 'Seven crates, fourteen shells. Same procedure: set the charge, move upwind, confirm the burn.'],
    },
    word: 'He has been under interrogation since before you landed. Clear the site before you open the cage.',
    debrief: [
      'Reyes is out and moving to a hide site on the coast. It was his report of the shells that sent you here. Corvane took his radio with him and used it to set the ambush.',
      'He names two of his team who were taken to Fort Copper Ridge: Lieutenant Grace Obi, a bomb disposal officer, and Sergeant Hanna Lind, a medic. Corvane made Obi inspect the shells for the sale, at gunpoint. They were put next to the launcher so that we would not strike it from the air.',
    ],
  },
  'Fort Copper Ridge': {
    captives: 2, // the cage holds as many as the objective names (see Prisoners): Obi and Lind
    tag: 'AIR DEFENCE SITE // EMBERWOOD',
    sit: 'An old hill fort holding the surface-to-air missile launcher that turned your extraction back. Four towers, T-wall perimeter. Two of the Veyran team, Lieutenant Grace Obi and Sergeant Hanna Lind, are caged across the lane from the launcher, which rules out an air strike. It has to be done by hand.',
    tasks: {
      sam: ['Destroy the missile launcher', 'It is the one system keeping our aircraft off the island. Place the charge on the launcher itself.'],
      rescue: ['Free Obi and Lind', 'Veyran security forces. Obi has had her hands on the shells and can tell us what they are. Get them clear of the launcher before the charge goes, if you have the choice.'],
    },
    word: 'Positive identification on every shot near that cage. There are two friendlies inside it.',
    debrief: [
      'The launcher is destroyed and both prisoners are out. The airspace is open, and we could lift you tonight. You stay until the job is finished.',
      'Obi confirms the shells are genuine and will work. Corvane made her inspect them at Timberline Depot, where the handover was meant to take place.',
    ],
  },
  'Timberline Depot': {
    tag: 'LOGISTICS SITE // GREENWOOD',
    sit: 'The container yard your team was sent to watch. Containers, a warehouse, a saw shed and long lines of sight between them. Security has gone back to routine since the ambush. One lot is stacked here, crated for air transport.',
    tasks: {
      hack: ['Copy the shipping manifest', 'We need serial numbers, not estimates. The manifest tells us how many shells landed, and whether any have already left.'],
      ammo: ['Destroy the shells', 'Seven crates, fourteen shells, packed and labelled for the aircraft.'],
    },
    word: 'We know what this place is to the two of you. Same drill as every other site.',
    debrief: [
      'The manifest accounts for all fifty-six serial numbers. Nothing has left Kestrel.',
      'It is signed by Elias Varga, who commanded the ambush from Camp Halberd. A note on it says where Corvane took Hale and Whitlock: to the aid station at Halberd.',
    ],
  },
  'Camp Halberd': {
    tag: 'CORVANE HEADQUARTERS // GREENWOOD', chief: 'Commander Varga',
    sit: 'Corvane\'s main camp: headquarters, barracks, workshop, aid station, and a light attack helicopter on the pad. Commander Elias Varga runs the island from here. Three prisoners are caged beside the headquarters: Major Miriam Osei, who commands the Veyran team, and two of her men.',
    tasks: {
      boss: ['Eliminate Commander Varga', 'High-value target one. He brokered the sale and planned the ambush. Without him, Corvane is a set of separate garrisons.'],
      hack: ['Download the headquarters files', 'Payment records, contacts and flight details. This is what identifies SALTMARSH and everyone behind him.'],
      heli: ['Destroy or steal the helicopter', 'If the alarm goes up, it will be crewed and hunting you within minutes. Deal with it on the ground.'],
      rescue: ['Free Major Osei and her men', 'The last of the Veyran team. They will run for the nearest gate as soon as the cage is open, so have it covered.'],
    },
    word: 'Two men do not win a stand-up fight in there. Take it apart quietly.',
    debrief: [
      'Varga is dead and Osei is safe. Hale and Whitlock are in the aid station. Their position is marked for the recovery team. They are going home.',
      'The files identify SALTMARSH as Adrian Keller, a serving intelligence officer under commercial cover. He came in through Dustline Airfield, and his aircraft was to be fuelled from Murkwater for the return leg.',
    ],
  },
  'Murkwater Fuel Depot': {
    tag: 'FUEL STORAGE // MURKMIRE',
    sit: 'Bulk aviation fuel and diesel in the swamp, away from the main roads: storage tanks, a pump station and a motor pool. It feeds Corvane\'s helicopters, and the aircraft that is to fly the buyer and his shells out.',
    tasks: {
      fuel: ['Destroy the fuel tanks', 'No fuel, no way out for the buyer.'],
    },
    gain: 'With the fuel gone, Corvane\'s helicopters stay on the pad when an alarm goes up, at every site.',
    word: 'Plan your way out before you set the charge, and do not stop to watch.',
    debrief: [
      'The fuel is gone. The buyer\'s pilot was told there would be none on the ground, and turned back over the sea.',
      'Any helicopter Corvane still has on the island has dry tanks: if the alarm goes, it stays on the pad.',
    ],
  },
  'Dustline Airfield': {
    tag: 'AIRSTRIP // SUNSCAR DESERT', chief: 'Adrian Keller',
    sit: 'A disused airstrip in the desert: a hangar, a headquarters building, a helipad and three watchtowers. Flat, open ground. The buyer, SALTMARSH, is here with one lot of shells, crated inside the wire. Corvane is guarding him because he has not paid yet.',
    tasks: {
      boss: ['Eliminate SALTMARSH', 'High-value target two: Adrian Keller, a foreign intelligence officer. If he gets off this island he will find another seller.'],
      ammo: ['Destroy the shells', 'Seven crates, fourteen shells, ready to be loaded.'],
      heli: ['Destroy or steal the helicopter', 'If the alarm goes up and there is fuel for it, it will be hunting you within minutes.'],
    },
    word: 'Keller does not leave the ground.',
    debrief: [
      'Keller is dead, and so is the sale.',
      'His phone was still connected. The last calls went to two submarines of his own service, sent to Saltreach Harbour on the east coast to bring him home.',
    ],
  },
  [AIRBASE]: {
    tag: 'MILITARY AIRFIELD // NORTHERN CAPE', chief: 'Colonel Rusk',
    sit: 'The centre of Corvane\'s air power, on the cape north of the mountains: a reinforced runway with hardened shelters, two maintenance hangars, a control tower and a command centre, held by the largest garrison on the island. Fighters, ground-attack jets, a transport and three helicopters are parked in the open and under cover. Colonel Stepan Rusk commands it from the operations room beside the control tower, with a security detail at his door. The fence is topped with concertina wire. The one road in passes a vehicle control point on the south side; towers with searchlights stand on all four corners, and gun and missile positions ring the field.',
    tasks: {
      boss: ['Eliminate Colonel Rusk', 'He built Corvane\'s air arm, and no aircraft leaves the ground without his word. He stays in the command centre, behind the T-walls.'],
      air: ['Destroy all aircraft', 'On the apron, in the shelters, in both hangars and on the pads. A charge on each will do it, and so will BANDIT\'s mortars for those in the open. The small attack helicopter can also be stolen.'],
    },
    word: 'Too big to fight your way through. Watch it from the high ground, go in at the breach in the wire, and mind the reaction force at the motor pool: they are the first to come when the alarm goes.',
    debrief: [
      'Rusk is dead and his aircraft are scrap. Corvane has lost the air over Kestrel for good.',
      'His flight orders show what they were for: the fighters were to escort the shells out to sea, and the attack jets were to find BANDIT\'s two posts and burn them. Both platoons owe you a drink.',
    ],
  },
  [RIGS]: {
    tag: 'OFFSHORE PLATFORMS // NORTH-WEST WATERS',
    sit: 'Three oil platforms in deep water off the north-west coast, joined to each other by bridges and to the land by nothing. Ironwake Alpha drills, Bravo separates oil from gas, and Charlie holds the crew quarters and the control room. They were built by Veyra. Corvane took them two years ago, sent the crews home, and has paid for this whole island with the oil ever since. About twenty men hold them, with marksmen on the drill floor and the process tower. Nobody watches the helideck, the highest place to shoot from. The only way on is from the sea: seven landings just above the water, each with a ladder up to the deck. Take a boat, or swim in under them. For the way back there is a helicopter on the helideck, over the crew quarters. Their floodlights and rooms run off one generator, on Bravo.',
    tasks: {
      rigs: ['Secure the three rigs', 'Clear Ironwake Alpha, Bravo and Charlie of every Corvane guard, in any order. The small flare platform counts with Charlie. Once all three are quiet, BANDIT can put its own people on them and take the production back.'],
      hack: ['Download the production data', 'In the control room on Ironwake Charlie, the low building with the white dome. It shows how much oil Corvane has sold, and to whom.'],
    },
    word: 'Everyone up there is looking at the sea. Go in at night or under water, pick the landing nobody is watching, and mind the edge.',
    debrief: [
      'All three platforms are quiet. BANDIT is sending men out by boat to hold them, and a Veyran crew will have the pumps running again within the week.',
      'The production data covers two years of tankers, buyers and bank accounts. Corvane\'s other operations were paid for with this oil too, and all of them have just lost their income.',
    ],
  },
  [HOLLOW]: {
    tag: 'UNDERGROUND COMMAND BUNKER // SUNSCAR COAST', chief: 'Major Drago',
    sit: 'A walled compound on a desert cape in the south-east, and most of it is under your feet. An air raid bunker was cut into the rock here decades ago. Corvane has reopened it: two operations rooms, an armoury, stores, bunks and a depot, ten metres down along two tunnels. There are four ways in. The ramp behind the gate leads to the great doors, and everyone watches it. On the concrete roof there is a hut with two flights of stairs and a hooded air shaft with a long ladder. In the cliff on the sea side, a smaller door opens towards the beach.',
    tasks: {
      boss: ['Eliminate Major Drago', 'Runs Corvane\'s war from underground and has not been seen in daylight for a month. The command room is off the west tunnel, next to the main operations room.'],
      hack: ['Copy the war plans', 'On the console in the main operations room, at the north end of the bunker. They should say where the cargo in the depot came from, and who it was meant for.'],
      track: ['Tag the weapons cargo', 'Cases of weapons with no markings, in the depot in the middle of the bunker. Nobody on our side has seen anything like them. Do not blow them up: plant a tracker beacon on each of the three lots, and BANDIT will recover the cargo and take it apart to find out who builds it.'],
      array: ['Destroy the satellite dishes', 'Three of them, on the roof of the bunker. They are how it gives its orders.'],
    },
    word: 'Four ways in means four ways out for them too. The men down there will not come up to help the yard, whatever happens: they dig in and wait for you, room by room. Cut the power and they are blind; you have night vision and they do not.',
    debrief: [
      'The bunker is silent and all three beacons are live. BANDIT is on the way for the cargo. Drago never got a message out.',
      'The plans give no name for whoever built those weapons, only a delivery date: the second shipment was due next month. Now we will be watching for it.',
    ],
  },
  [NEREID]: {
    tag: 'COVERT MEDICAL SITE // WEST COAST',
    sit: 'From the air it is nothing: one small landing stage off the west coast, a hut, a crane and three bored guards. But supply boats leave four times more there than three men can eat. Thirty metres under the stage, a hatch is set into the sea bed. Below it lies Nereid Station, six floors cut down into the rock. It was built to treat divers. Corvane runs it as a containment laboratory: a haemorrhagic virus is being made into a weapon there, together with the only serum against it, and both are tested on prisoners. It is under the sea for one reason. If the virus ever gets out, they open the valves and the sea buries it, along with everyone inside. The only way in is the way their divers use. Go down to the hatch, through the flooded shaft, and into the lock at the end of it, which pumps itself dry around you.',
    tasks: {
      hack: ['Copy the trial records', 'On the console in the control room, one floor down from the lock. They should tell us who was tested on, how far they have got, and who has asked for it.'],
      sample: ['Take the virus samples', 'A sealed green case on the bench in the cold store, two floors from the bottom. It holds the strain and the serum. Our doctors need both to make a vaccine.'],
      flood: ['Drown the station', 'Use their own last resort. Three big wheels in the pump hall on the lowest floor hold back the sea. Open all three and get out: up the stairs if you are quick, or let the water lift you up the well. The lock gives way when the water reaches it.'],
    },
    word: 'Every man down there keeps to his own floor, so take them one at a time. Touch nothing on the containment floor. And once those wheels are open, nobody can shut them again.',
    debrief: [
      'Nereid Station is under water, all six floors of it. Salt water and thirty metres of sea have done what it was built to do.',
      'The records name forty-one people who were brought in, and none who left. The plan was to let it loose in a city, wait, and then sell the serum to whoever was still standing. The first shipment was three months away. The case is on its way to a military hospital, and there will be a vaccine.',
    ],
  },
  'Saltreach Harbour': {
    tag: 'SUBMARINE BERTH // EAST COAST',
    sit: 'The old commercial port, and the largest site on the island: a walled yard, a long warehouse, bunkers, and a quay across a canal. Two submarines of the buyer\'s own service have come in under it. They carry the formula, two of the chemists who made Nightjar, and enough precursor to start again somewhere else. Two footbridges cross to the quay, and the canal is open to the sea at both ends, so you can also swim in. The approaches from the sea are mined: old contact mines moored at the surface, in two rows from shore to shore, with one swept lane to the south-east. The submarines wait fifty metres down, inside that line, in a hall of heavy steel sunk into the sea bed. Its sea doors are worked from the command centre, and stand open once that is destroyed. A divers\' tunnel leads straight in. It starts under water in the dock of the red boat shed. Its doors open once the command centre is gone and the berth plans are in our hands.',
    tasks: {
      comms: ['Destroy the command centre', 'The bunker at the north end of the quay. Everything the submarines are told comes from the operations room in there, and it holds their sea doors shut. Set the charge on the plot table in the middle: it takes the whole building. You have twenty seconds, so be well across the quay.'],
      hack: ['Download the data logs', 'On the machines at the west end of the long warehouse. They hold the berth plans, the minefield and the control for the tunnel doors.'],
      subs: ['Destroy both submarines', 'Two limpet charges on each hull: bow and engine room. Nothing is armed until all four are on, then you have thirty seconds. A blast carries further in water than in air, so get well clear.'],
    },
    word: 'The biggest site on the island, and the deepest. Take your time over it, and send them both to the bottom.',
    debrief: [
      'Both submarines are wrecks, and the formula and the precursor went down with them. Nobody will be making Nightjar again.',
    ],
  },
};

export const FINALE = {
  title: 'Mission Complete',
  body: [
    'Fifty-six of fifty-six shells destroyed, confirmed by serial number. Both submarines are wrecks, and Nightjar went down with them. Keller and Varga are dead. The headquarters files have gone to the people who will deal with the rest of the network.',
    'Major Osei and her team have been brought in to BANDIT, all of them alive. Both platoons are striking their tents: Kestrel is Veyra\'s again, and it can go back to being an empty island.',
    'The first aircraft into Kestrel landed at Camp Halberd. Sergeant First Class Marcus Hale and Staff Sergeant Owen Whitlock were carried out by their own unit. The second aircraft is for you.',
  ],
  sign: `${HANDLER}: Reaper One, Reaper Two, your aircraft is two minutes out. Mark your position. Good work, both of you.`,
};

// What there is to do at a site, line by line: things that are one objective (t.set: every aircraft on the air base) are one line,
// with how many of them are done.
export function lines(base, tasks) {
  const out = []; for (const t of tasks) { let l = t.set && out.find((q) => q.set === t.set); if (!l) out.push((l = { set: t.set, kind: t.set || t.kind, t, n: 0, of: 0, label: (t.set && label(base, t.set)) || t.label, why: why(base, t.set || t.kind) })); l.of++; if (t.done) l.n++; }
  for (const l of out) l.done = l.n === l.of; return out;
}

export const site = (name) => SITES[name] || null;
export function label(base, kind) { const s = SITES[base]; return s && s.tasks[kind] ? s.tasks[kind][0] : null; }
export function why(base, kind) { const s = SITES[base]; return s && s.tasks[kind] ? s.tasks[kind][1] : ''; }
