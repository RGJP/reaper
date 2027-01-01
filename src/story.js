// The story: Operation NOX. A private army is selling stolen nerve agent shells to a foreign intelligence officer. A team of four
// went in to stop the sale, was ambushed, and two of them are left. One operation, eighteen sites, taken in whatever order the
// player likes. So no text here may count on another site being done or not: each stands by itself, and each turns up one piece of
// the same thing. CHAIN is only the order they are listed in; its first is the mission a new campaign starts with.
//
// What is behind it, all of it told somewhere, none of it told twice as news:
//  - SALTMARSH (Adrian Keller) is no passing customer. His service has paid for Kestrel from the start (Ironwake).
//  - The shells are for Port Asher, Veyra's capital (Halberd). Corvane was then to land there as peacekeepers, in kit with no
//    markings, and stay (Hollow Point); its aircraft were to keep everybody else out (Blackfrost), its ship to close the port (Shrike).
//  - Captain Reyes was taken before the team landed and was made to report the way in as clear. He put the duress word in it. The
//    operations centre logged the word, and nobody acted on it (Whiteout, Glacier). That is what killed Hale and Whitlock.
//  - The crews of the Ironwake rigs were never sent home, as Corvane said they were: they are at the bottom of the mine (Redwater).
//  - Corvane lives by more than one trade. The rifles it runs through the ruins are Veyra's own, sold out of its depots by its own officers: that is why
//    BANDIT came ashore with so little ammunition (Vesara).
//  - Hale stayed on the gun, Whitlock went back for him. They are at Camp Halberd, and they are going home (the ending).
// What the text promises the game does: hacking the relay marks its garrison on the map, the relay going down slows their
// reinforcements, burning the fuel keeps their helicopters on the ground, and the prisoners cut loose run for it. The numbers
// are those on the ground too: seven crates in every stack (props.js ammoPile), four stacks on the island, and as many
// people in a cage as `captives` says (three where it says nothing): nine in all.
// How it is told: orders and reports, as a headquarters would write them, and men on a radio who say less than they mean. Plain
// words wherever the trade's own would leave the player guessing. The chemistry stays out of it.

import { HOLLOW } from './hollow.js';
import { NEREID } from './nereid.js';
import { REDWATER } from './pit.js';
import { SHRIKE } from './shrike.js';
import { VESARA } from './ruins.js';

export const OP = 'OPERATION NOX';
export const HANDLER = 'ANVIL'; // the task force's operations centre

export const AIRBASE = 'Blackfrost Air Base'; // on the northern cape (airbase.js)
export const HOARFROST = 'Battery Hoarfrost'; // the guns up in the mountains
export const RIGS = 'Ironwake Oil Field'; // in the sea off the north-west coast (oilrig.js)
// The friendly forces on the island: Veyra, the nearest country, whose recon team was taken last week. Two platoons, two
// temporary posts (outpost.js), one call sign on the radio; their mortars fire the player's air support (airsupport.js).
export const BANDIT = 'BANDIT';

export const CHAIN = [
  'Amberleaf Checkpoint', 'Ridgeway Relay', 'Station Whiteout', 'Glacier Outpost', 'Fort Copper Ridge',
  'Timberline Depot', 'Camp Halberd', 'Murkwater Fuel Depot', 'Dustline Airfield',
  HOARFROST, AIRBASE, RIGS, VESARA, REDWATER, HOLLOW, NEREID, SHRIKE,
  'Saltreach Harbour',
];

export const INTRO = {
  tag: `${OP} // FRAGO 2 // KESTREL ISLAND // H+31`,
  title: 'Change of Mission',
  body: [
    `<b>Situation.</b> Kestrel Island has been empty for decades: abandoned farms, a few cabins, no civilians. Two years ago Corvane Group, a private military company, moved in without a word and built bases, an airstrip and air defences. Five weeks ago it took delivery of fifty-six 155 mm nerve agent shells, type Nightjar, stolen on their way to be destroyed. It is selling them for forty million dollars to a foreign intelligence officer. We track him as SALTMARSH. We do not have a target. We assess that it is a city.`,
    `<b>The ambush.</b> Reaper, a GBTF Tier One fireteam of 4 operators, went ashore to confirm the shells at Timberline Depot and stop the handover. A Veyran recon team with eyes on the depot had reported the approach clear. It was not. You were hit from three sides, 400 metres short of the objective. Reaper Three, Sergeant First Class Marcus Hale, stayed on the gun so the rest of you could break contact. Reaper Four, Staff Sergeant Owen Whitlock, went back for him. Both were killed in action. You and Reaper Two have been in a hide on the west coast for thirty-one hours.`,
    `<b>Air threat.</b> The aircraft sent to pull you out was locked up by the missile launcher at Fort Copper Ridge and had to abort. Nothing flies to Kestrel while that launcher works, and the west coast is watched too closely now for a boat. There is no QRF. There is no medevac.`,
    `<b>Friendly forces.</b> Kestrel lies in Veyran waters, and Veyra wants it back. Two nights ago two of its platoons came ashore on the far east and south coasts. Their call sign is BANDIT. They hold two posts, CP 1 and CP 2, marked in green on your map: a bunk, a hot meal, ammunition, vehicles and mortars. They are too few to hit Corvane's sites, but their tubes are yours. Corvane sends small patrols out to find them. If one does while you are there, lend a hand.`,
    `<b>The sea.</b> Corvane runs armed inflatables round the island, two men in each, a short way off the beaches. They cut the engine now and then to watch the shore. Near the water stay low, or go under it.`,
    `<b>Mission.</b> Reaper finds and destroys all fifty-six shells, takes down the air defence, and kills the men running the sale, in order to stop a chemical attack on a civilian population.`,
    `<b>Execution.</b> The ambush broke up the handover before any money was paid. The shells are still here, split over four sites. We have fixed eighteen Corvane sites in all, and every one is on your map. Which one, when and how is your call. The nine men and women of the Veyran recon team are being held on this island. Bring them out where you find them.`,
    `<b>Rules of engagement.</b> Corvane is declared hostile: you do not need to be fired on first. Near the cages, identify your target before every shot.`,
    `<b>Reaper Two</b>, Sergeant First Class Eli Tanner, is on your shoulder with a suppressed MK18. Mark a man and he holds on him until you give the word or fire yourself. If it goes loud, he fights beside you.`,
  ],
  sign: `${HANDLER}: They think you are dead or running. Use that for as long as it lasts. Nobody in this room has gone home since the ambush, and nobody will until you do.`,
};

// The opening, told before a new campaign (opening.js): a picture of the island (stage.js openingShot; none: a black screen
// and the fight heard from far off) and a few lines over it.
export const OPENING = [
  { shot: 'island', tag: 'Kestrel Island', lines: ['Nobody has lived here for thirty years. That is why they chose it.', 'Two years ago a private army came ashore at night, built its bases and told no one.'] },
  { shot: 'camp', tag: 'Corvane Group', lines: ['Former soldiers from a dozen armies. Well trained, well paid, and thrown out of the last army that had them.', 'They fight the wars that governments deny.'] },
  { shot: 'shells', tag: 'Nightjar', lines: ['Five weeks ago fifty-six nerve agent shells disappeared on their way to be destroyed.', 'They came here. Corvane has a buyer.'] },
  { shot: 'crate', lines: ['You would not see it. You would not smell it. One shell over a crowded street kills hundreds.', 'Fifty-six is not a weapon for a battlefield. It is a weapon for a city.'] },
  { shot: 'deal', tag: 'The handover', lines: ['Reaper, a GBTF Tier One fireteam of 4 operators, went in to stop the sale.', 'The last report from the men watching this depot said the way in was clear.'] },
  { shot: null, pace: 2.4, lines: ['Reaper Three stayed on the gun so the others could get out. Reaper Four went back for him.', 'Sergeant First Class Marcus Hale<span>Reaper Three. Killed in action.</span>', 'Staff Sergeant Owen Whitlock<span>Reaper Four. Killed in action.</span>'] },
  { shot: 'launcher', lines: ['The aircraft sent for the two who were left was locked up by this launcher, and had to turn back.', 'While it stands, nobody is coming.'] },
  { shot: 'overlook', tag: 'Thirty-one hours after the ambush', lines: ['The shells are still on this island. So is the man who came to buy them.', 'You are Reaper One. Reaper Two is on your shoulder. Corvane thinks you are running.'] },
];

// Per site: the briefing (tag, situation, the objectives with their label and reason, the operations centre's
// word), what clearing it changes elsewhere (gain), and the debrief, which is what it turned up. The count of shells is added by
// campaign.js. freed: what the first one out of the cage says (prisoners.js).
// net: what is said over the radio there (radio.js): `go` on coming near it, `done` once it is cleared, and one under an
// objective's own name when that one is done. Each line is [who, words]: 2 Reaper Two (left out when he is not along),
// R the report from the ground (Reaper Two, or the player without him), A the operations centre, B Bandit.
export const SITES = {
  'Amberleaf Checkpoint': {
    tag: 'VEHICLE CHECKPOINT // WEST COAST',
    sit: 'A checkpoint on the coast road. One tower, a squad or less, manned round the clock. Everything that moves between the landing beach and the inland bases is stopped and logged here. Three of the Veyran recon team are caged inside the wire. They were watching this road the night you were hit, and were caught the morning after.',
    tasks: {
      rescue: ['Free the three detainees', 'Veyran recon. They saw the trucks roll that night. Right now they are the only witnesses we have.'],
      hack: ['Download the vehicle log', 'Every truck, load and destination, with a time against it. It tells us where the shells went.'],
    },
    word: 'Small post, bored men. Watch one full patrol cycle before you move. The moment that siren sounds, you stop being dead.',
    freed: ['Veyran scout', 'We counted the trucks. Get us out and we\'ll tell you all of it.'],
    net: {
      go: [[2, 'Eyes on the checkpoint. One tower, foot patrol. The cage is inside the wire.'], [2, 'Slow is fine. We have nowhere else to be.']],
      rescue: [['R', 'Anvil, Reaper. Three friendlies out of the cage. All walking.'], ['A', 'Good copy, three. That\'s the first good news in this room since the ambush.']],
      hack: [['R', 'Anvil, vehicle log is on its way to you.'], ['A', 'Receiving. We\'re pulling the night of the ambush first.']],
      done: [['A', 'Reaper, two covered trucks went inland ninety minutes after they hit you. Waved through.'], [2, 'Ninety minutes. They didn\'t even wait for daylight.']],
    },
    debrief: [
      'The detainees report two covered trucks and an escort heading inland ninety minutes after the ambush. The log matches. Both trucks were waved through without a search on the personal authority of Commander Elias Varga, who runs this island from Camp Halberd.',
      'The load was split four ways so that one strike could not take all of it: Ridgeway Relay, Glacier Outpost, Timberline Depot and Dustline Airfield.',
    ],
  },
  'Ridgeway Relay': {
    tag: 'COMMUNICATIONS SITE // GREENWOOD HILLS',
    sit: 'A hilltop relay: an equipment shelter, masts and a main transmitter. Every Corvane radio net on the island runs through it. Imagery shows seven crates inside the wire that were not there a week ago.',
    tasks: {
      hack: ['Copy the encryption keys', 'With their current keys we listen to Corvane in real time, and hear where every man on this hill is standing.'],
      relay: ['Destroy the transmitter', 'Only once you have the keys. Without the relay their sites cannot talk to each other, and their reaction force is slow off the mark.'],
      ammo: ['Destroy the shells', 'Seven crates, fourteen shells. They are inert until fired, and an incendiary charge burns them where they stand. Stay upwind.'],
    },
    gain: 'With the transmitter down, Corvane\'s reaction force is about a minute later to any alarm on the island.',
    after: { relay: 'hack' },
    word: 'Keys first, transmitter second. Drop that mast early and they change the keys, and we are deaf again.',
    net: {
      go: [[2, 'That mast is how they talked to each other while they were hitting us.'], [2, 'Keys, then the transmitter. I\'d like to hear them panic.']],
      hack: [['A', 'Keys are good, Reaper. We\'re in their net. We can hear them breathing.']],
      ammo: [['R', 'Anvil, shells are burning. Fourteen.'], ['A', 'Copy fourteen. Stay upwind of it.']],
      done: [['R', 'Anvil, Ridgeway is off the air.'], ['A', 'Confirmed. Half the island just started calling the other half and nobody is answering.']],
    },
    debrief: [
      'The shells at Ridgeway are ash and the transmitter is down. We are reading what is left of their traffic.',
      'They knew to the minute when our aircraft turned back. That track came from the radar at Station Whiteout, which feeds the launcher at Fort Copper Ridge.',
    ],
  },
  'Station Whiteout': {
    tag: 'EARLY WARNING RADAR // FROSTPEAKS',
    sit: 'An old weather station above the snow line, now Corvane\'s early warning radar. It picks up aircraft long before they reach the coast and hands the track to the missile crew. Open ground on most approaches, long sight lines, two towers.',
    tasks: {
      radar: ['Destroy the radar', 'Without it the missile crew has to search with its own set, at much shorter range.'],
      hack: ['Download the radar and satellite logs', 'This is the island\'s only satellite uplink. The logs show who Corvane talks to, and what was sent from here on the night of the ambush.'],
    },
    word: 'You will leave tracks in the snow, and they will follow them. Pick your way in, and assume you will need a different one out.',
    net: {
      go: [[2, 'White ground, long sight lines, two towers. I\'ve had better ideas than this.'], [2, 'Watch your tracks. They will.']],
      radar: [['A', 'Their early warning just went dark. The pilots send their regards.']],
      hack: [['A', 'Logs received. Reaper, there\'s something in here from the night you went in. Stand by.']],
      done: [['A', 'Reaper, this is Anvil Actual. Read the debrief. You should hear it from us.'], [2, 'That does not sound like good news.']],
    },
    debrief: [
      'Early warning is down. The satellite logs show nine calls to one number abroad: the buyer, SALTMARSH. A cargo aircraft was booked into Dustline Airfield to collect him and the shells.',
      'They also show how Corvane was waiting for you. Captain Daniel Reyes led the recon team that found the shells. He was captured six hours before you landed. The last report, the one that called the approach clear, was sent from here with a gun to his head.',
      'He put the duress word in it. It is in our own log, time-stamped, four hours before you walked into that tree line. We received it and nobody acted on it. That is on us, not on him. They took him to Glacier Outpost.',
    ],
  },
  'Glacier Outpost': {
    captives: 1, // Captain Reyes, and nobody else
    tag: 'OBSERVATION POST // NORTHERN PASS',
    sit: 'A hardened post on the only road through the mountains. T-wall perimeter, bunker, two towers. Captain Daniel Reyes, who led the Veyran recon team and found the shells, is held here alone, away from anyone he could talk to. One lot of shells is waiting for transport.',
    tasks: {
      rescue: ['Free Captain Reyes', 'He followed the shells for three days before they caught him. It was his voice that called the way in clear. He is owed a chance to explain it.'],
      ammo: ['Destroy the shells', 'Seven crates, fourteen shells. Set the charge, move upwind, confirm the burn.'],
    },
    word: 'He has been under interrogation since before you landed. Clear the site before you open that cage.',
    freed: ['Captain Reyes', 'I gave them the duress word. I said it twice. Did nobody hear me?'],
    net: {
      go: [[2, 'That\'s where they\'re keeping Reyes. Last voice we heard before it all went wrong.'], [2, 'I want to hear it from him.']],
      rescue: [['R', 'Anvil, Reaper. We have Reyes. He\'s in a bad way, but he\'s on his feet.'], ['A', 'Copy, Reyes is out. Tell him his report got here. Tell him it was the truth.']],
      ammo: [['R', 'Fourteen shells burning.'], ['A', 'Copy fourteen.']],
      done: [[2, 'He gave us everything he had. Somebody was supposed to be listening.'], ['A', 'We know, Two. We know.']],
    },
    debrief: [
      'Reyes is out and moving to a hide on the coast. Corvane had him on his knees when he sent that last report. He put the duress word in it twice, and the word was missed at our end. He has spent every hour since believing that he killed your men. He did not.',
      'He names two of his people who were taken to Fort Copper Ridge: Lieutenant Grace Obi, bomb disposal, and Sergeant Hanna Lind, a medic. Corvane made Obi inspect the shells for the sale, at gunpoint. Both are caged beside the launcher, so that we would not strike it from the air.',
    ],
  },
  'Fort Copper Ridge': {
    captives: 2, // the cage holds as many as the objective names (see Prisoners): Obi and Lind
    tag: 'AIR DEFENCE SITE // EMBERWOOD',
    sit: 'An old hill fort, and the missile launcher that turned your extraction back. Four towers, T-wall perimeter. Two of the Veyran team, Lieutenant Grace Obi and Sergeant Hanna Lind, are caged across the lane from the launcher. They are human shields, and it works: we cannot touch it from the air. It has to be done by hand.',
    tasks: {
      sam: ['Destroy the missile launcher', 'The one system keeping our aircraft off this island. Put the charge on the launcher itself.'],
      rescue: ['Free Obi and Lind', 'Obi has had her hands on the shells and can tell us what they are. If you have the choice, get them clear before the charge goes.'],
    },
    word: 'Positive identification on every shot near that cage. There are two friendlies inside it, and they are there because Corvane knows we will hesitate.',
    freed: ['Lieutenant Obi', 'Obi, bomb disposal. Those shells are real. I had to sign for them.'],
    net: {
      go: [[2, 'There\'s the launcher. And there\'s the cage, right next to it.'], [2, 'Check your backdrop. Every shot.']],
      sam: [['R', 'Anvil, launcher is destroyed. I say again, launcher is destroyed.'], ['A', 'Copy. Airspace is open. You should hear this room.']],
      rescue: [['R', 'Anvil, two friendlies out. Obi and Lind.'], ['A', 'Good copy, two.']],
      done: [['A', 'Reaper, Anvil Actual. We can have a bird on the ground for you tonight. Say the word.'], [2, 'Tell them to keep it warm. We\'re not finished here.']],
    },
    debrief: [
      'The launcher is destroyed and both prisoners are out. The airspace is open. You were offered a way off this island tonight and turned it down. That is in the log too.',
      'Obi confirms that the shells are genuine and will work. Corvane made her inspect them at Timberline Depot, one by one, while the buyer watched. She says he asked only one question: how far it carries on the wind.',
    ],
  },
  'Timberline Depot': {
    tag: 'LOGISTICS SITE // GREENWOOD',
    sit: 'The container yard your team was sent to watch. Containers, a warehouse, a saw shed, and long lines of sight between them. Security has gone back to routine: they think it is over. One lot is stacked here, crated for the aircraft. The ambush site is in the tree line, 400 metres out.',
    tasks: {
      hack: ['Copy the shipping manifest', 'We need serial numbers, not estimates. The manifest says how many shells landed, and whether any have already left.'],
      ammo: ['Destroy the shells', 'Seven crates, fourteen shells. This is what the four of you came for.'],
    },
    word: 'We know what this place is to the two of you. If you need to wait for dark, wait for dark. Then do it like any other target.',
    net: {
      go: [[2, 'That\'s the tree line. That\'s where Hale set up the gun.'], [2, 'I\'m good. Let\'s go to work.']],
      ammo: [['R', 'Anvil, Timberline shells are burning.'], ['A', 'Copy, fourteen. That was the job, Reaper. The four of you just finished it.']],
      hack: [['A', 'Manifest received. Checking serial numbers now.']],
      done: [[2, 'Owen has a daughter. Three weeks old. He showed everybody the picture on the way in.'], [2, 'Somebody is going to tell her he went back.']],
    },
    debrief: [
      'The manifest accounts for all fifty-six serial numbers. Nothing has left Kestrel.',
      'It is signed by Elias Varga, who planned the ambush from Camp Halberd. A note in the margin says where Corvane took Hale and Whitlock: to the aid station at Halberd.',
    ],
  },
  'Camp Halberd': {
    tag: 'CORVANE HEADQUARTERS // GREENWOOD', chief: 'Commander Varga',
    sit: 'Corvane\'s main camp: headquarters, barracks, workshop, aid station, and a light attack helicopter on the pad. Commander Elias Varga runs the island from here. He was special forces himself until they threw him out, and he set your ambush the way you would have set it. Three prisoners are caged beside the headquarters: Major Miriam Osei, who commands the Veyran team, and two of her men.',
    tasks: {
      boss: ['Eliminate Commander Varga', 'HVT 1. He brokered the sale and planned the ambush. Without him Corvane is a string of garrisons with nobody to call.'],
      hack: ['Download the headquarters files', 'Payments, contacts, flight details. This is what puts a name to SALTMARSH, and a target to the shells.'],
      heli: ['Destroy or steal the helicopter', 'If the alarm goes up it will be crewed and hunting you within minutes. Deal with it on the ground.'],
      rescue: ['Free Major Osei and her men', 'They will run for the nearest gate the moment that cage is open. Have it covered.'],
    },
    word: 'Two men do not win a stand-up fight in there. Take it apart quietly. And Reaper: this is a target, not a grudge.',
    freed: ['Major Osei', 'Osei, Veyran forces. My men first. Then me.'],
    net: {
      go: [[2, 'Varga is in there. He knows our playbook. He used to run the same one.'], [2, 'So we do it slower than he would.']],
      boss: [['R', 'Anvil, Reaper. Jackpot. Varga is dead.'], ['A', 'Copy jackpot. Time is logged.']],
      rescue: [['R', 'Major Osei and two are out of the cage.'], ['A', 'Good copy, three. Bandit is going to want to hear that from you.']],
      hack: [['A', 'Files are coming through. There\'s a city in here, Reaper. We have the target.']],
      done: [['R', 'Anvil, Reaper Two. We found them. Hale and Whitlock. They\'re in the aid station.'], ['A', 'Copy, Two. Mark the position. They\'re coming home.'], [2, 'Thank you, Anvil.']],
    },
    debrief: [
      'Varga is dead and Osei is safe. Hale and Whitlock are in the aid station, side by side, with a blanket over each. One of the Veyran prisoners did that. Their position is marked for recovery. They are going home.',
      'The files put a name to SALTMARSH: Adrian Keller, a serving intelligence officer under commercial cover. He came in through Dustline Airfield, and his aircraft was to be fuelled from Murkwater for the way back.',
      'They also give the target. Port Asher, the capital of Veyra. Four hundred thousand people. BANDIT\'s families live there. Their officers have been told; the men have not.',
    ],
  },
  'Murkwater Fuel Depot': {
    tag: 'FUEL STORAGE // MURKMIRE',
    sit: 'Aviation fuel and diesel in the swamp, well off the main roads: storage tanks, a pump station and a motor pool. It keeps Corvane\'s helicopters in the air, and it is meant to fill the aircraft that takes the buyer and his shells out.',
    tasks: {
      fuel: ['Destroy the fuel tanks', 'No fuel, no way out for the buyer, and nothing over your heads.'],
    },
    gain: 'With the fuel gone, Corvane\'s helicopters stay on the pad when an alarm goes up, at every site.',
    word: 'Plan your way out before you set the charge. Then use it. Do not stop to watch.',
    net: {
      go: [[2, 'You smell that? One tracer in the wrong place and we all go home early.'], [2, 'Way out first. Then the charge.']],
      done: [['A', 'Reaper, we can see that from orbit.'], [2, 'They can see it from the moon.'], ['A', 'The buyer\'s pilot just turned round over the sea. Good work.']],
    },
    debrief: [
      'The fuel is gone. The buyer\'s pilot was told there would be none on the ground, and turned back over the sea.',
      'Any helicopter Corvane still has is sitting on dry tanks: if the alarm goes, it stays on the pad.',
    ],
  },
  'Dustline Airfield': {
    tag: 'AIRSTRIP // SUNSCAR DESERT', chief: 'Adrian Keller',
    sit: 'A disused strip in the desert: a hangar, a headquarters building, a helipad and three watchtowers. Flat, open ground. The buyer, SALTMARSH, is here with one lot of shells, crated inside the wire. He could have run after the ambush. He stayed, because he still means to leave with them. Corvane is guarding him because he has not paid yet.',
    tasks: {
      boss: ['Eliminate SALTMARSH', 'HVT 2: Adrian Keller, a foreign intelligence officer. If he gets off this island he finds another seller, and we start again with no warning.'],
      ammo: ['Destroy the shells', 'Seven crates, fourteen shells, ready to be loaded.'],
      heli: ['Destroy or steal the helicopter', 'If the alarm goes up and there is fuel for it, it will be hunting you within minutes.'],
    },
    word: 'He has a passport, a lawyer and a government that will swear it never heard of him. He does not leave the ground.',
    net: {
      go: [[2, 'All this for a man in a clean shirt.'], [2, 'No cover for two hundred metres. Find the low ground.']],
      boss: [['R', 'Anvil, jackpot. SALTMARSH is dead.'], ['A', 'Copy jackpot. The sale is over.']],
      ammo: [['R', 'Fourteen more burning.'], ['A', 'Copy fourteen.']],
      done: [[2, 'His phone is still on. Somebody is trying to reach him.'], ['A', 'Let it ring, Two. We\'re tracing it.']],
    },
    debrief: [
      'Keller is dead, and so is the sale. He had a forecast in his jacket: wind, five days ahead, for a city on the Veyran coast.',
      'His phone was still connected. The last calls went to two submarines of his own service, sent to Saltreach Harbour on the east coast to bring him home.',
    ],
  },
  [HOARFROST]: {
    tag: 'HOWITZER BATTERY // FROSTPEAKS',
    sit: 'Three towed 155 mm howitzers, dug in on a shelf high in the mountains with nothing near them but snow. From there they reach every beach on the island and a good way out to sea. Two towers, sandbagged gun pits, a fire direction centre with its own masts. The shells stacked by the guns are ordinary high explosive. They are not Nightjar, and they are not in our count.',
    tasks: {
      gun1: ['Destroy the north-east gun', 'A charge on the carriage. It does not have to fall apart, it only has to be past mending.'],
      gun2: ['Destroy the north-west gun', 'BANDIT\'s two posts are tents and sandbags. If Corvane ever finds them, these guns end the landing in ten minutes.'],
      gun3: ['Destroy the south-east gun', 'All three. One gun left standing is still a battery.'],
      hack: ['Copy the firing log', 'In the fire direction centre. Every round these guns have fired, when, and at what.'],
    },
    word: 'It is a long walk in over open snow, and they can see most of it. Go at night if you can, and use the ridges.',
    net: {
      go: [[2, 'Three big guns and a very long view.'], [2, 'Bandit\'s been sleeping under those for two nights. Let\'s not tell them how close that was.']],
      hack: [['R', 'Anvil, firing log is on its way.'], ['A', 'Receiving. There\'s a shoot in here that isn\'t training. Stand by.']],
      done: [['R', 'Anvil, Hoarfrost is out of action. Three guns, all scrap.'], ['B', 'Reaper, Bandit. We felt that from the beach. Somebody here just started breathing again.']],
    },
    debrief: [
      'The battery is finished. The landing beaches and both BANDIT posts are out of reach of anything heavier than a mortar.',
      'The log explains why a private army wanted guns of this calibre. Four weeks ago they fired six shells at an empty patch of sea, for one guest. The shells held only water, and were balanced to fly exactly as Nightjar does. The guest was SALTMARSH. He was not buying shells on trust. He had come to see that they would work.',
    ],
  },
  [AIRBASE]: {
    tag: 'MILITARY AIRFIELD // NORTHERN CAPE', chief: 'Colonel Rusk',
    sit: 'Corvane\'s air force, on the cape north of the mountains: a reinforced runway with hardened shelters, two hangars, a control tower and a command centre, held by the largest garrison on the island. Fighters, ground-attack jets, a transport and three helicopters stand in the open and under cover. Colonel Stepan Rusk commands it from the operations room beside the control tower, with a security detail at his door. The fence is topped with concertina wire. The one road in passes a control point on the south side, towers with searchlights stand on all four corners, and gun and missile positions ring the field.',
    tasks: {
      boss: ['Eliminate Colonel Rusk', 'HVT 3. He built Corvane\'s air arm, and nothing leaves the ground without his word. He stays in the command centre, behind the T-walls.'],
      air: ['Destroy all aircraft', 'On the apron, in the shelters, in both hangars and on the pads. A charge on each will do it, and so will BANDIT\'s mortars for those in the open. The small attack helicopter can also be stolen.'],
    },
    word: 'You cannot fight your way through this one. Watch it from the high ground, go in at the breach in the wire, and mind the reaction force at the motor pool: they are first out of the door when the alarm goes.',
    net: {
      go: [[2, 'That\'s not a base. That\'s an air force.'], [2, 'Two of us. All right. One aircraft at a time.']],
      boss: [['R', 'Anvil, jackpot. Rusk is dead.'], ['A', 'Copy jackpot. Nobody left up there to give the order.']],
      air: [['R', 'Anvil, every airframe on Blackfrost is scrap.'], ['A', 'Copy all. We\'re going to need a bigger whiteboard.']],
      done: [['B', 'Reaper, Bandit. We can see the smoke from here. Is that what we hope it is?'], [2, 'That\'s what it is, Bandit. The sky is yours.']],
    },
    debrief: [
      'Rusk is dead and his aircraft are scrap. Corvane has lost the air over Kestrel for good.',
      'His flight orders are dated, and they do not stop at this island. The attack jets were to burn BANDIT\'s two posts at first light. The fighters were to escort the shells out to sea, then close the sky over the Veyran coast for forty-eight hours and turn back anything that tried to come in. Including the hospital flights.',
    ],
  },
  [RIGS]: {
    tag: 'OFFSHORE PLATFORMS // NORTH-WEST WATERS',
    sit: 'Three oil platforms in deep water off the north-west coast, joined to each other by bridges and to the land by nothing. Ironwake Alpha drills, Bravo separates oil from gas, and Charlie holds the crew quarters and the control room. Veyra built them. Corvane took them two years ago, sent the crews home, and has lived off the oil ever since. Twelve men hold them, half of them walking the bridges from one platform to the next, with a marksman each on the drill floor and the process tower. Nobody watches the helideck, the highest place to shoot from. The only way on is from the sea: seven landings just above the water, each with a ladder up to the deck. Take a boat, or swim in under them. For the way back there is a helicopter on the helideck, over the crew quarters. Their floodlights and rooms run off one generator, on Bravo.',
    tasks: {
      rigs: ['Secure the three rigs', 'Clear Ironwake Alpha, Bravo and Charlie of every Corvane guard, in any order. The small flare platform counts with Charlie. Once all three are quiet, BANDIT puts its own people on them.'],
      hack: ['Download the production data', 'In the control room on Ironwake Charlie, the low building with the white dome. Two years of money, in and out. We want to know who else has been paying.'],
    },
    word: 'Everyone up there is looking at the sea. Go in at night or under water, pick the landing nobody is watching, and mind the edge.',
    net: {
      go: [[2, 'Steel, wind and a long way down. Hale would have loved this.'], [2, 'Pick the ladder nobody is looking at.']],
      rigs: [['R', 'Bandit, Reaper. All three decks are clear. Come and get your rigs.'], ['B', 'Reaper, Bandit. Boats are on the way. You have no idea what this means at home.']],
      hack: [['A', 'Data received. Reaper, some of this money didn\'t come from oil.']],
      done: [['A', 'Ironwake is Veyran again. Their crews are already packing.']],
    },
    debrief: [
      'All three platforms are quiet. BANDIT is sending men out by boat to hold them, and a Veyran crew will have the pumps running within the week.',
      'The books go back two years: tankers, buyers, bank accounts. The first eleven payments into them are not for oil. They came from a front company belonging to SALTMARSH\'s own service, before the first hut on Kestrel was built. He did not find Corvane. He put them here.',
    ],
  },
  [VESARA]: {
    tag: 'SMUGGLING DEPOT // SUNSCAR DESERT', chief: 'Silas Renn',
    sit: 'A Roman city on the edge of the desert, dug out a hundred years ago and left to the goats: a triumphal arch, a temple, street after street of broken walls. It is a protected site. Every army in the world has it on the list of places it may not bomb, and Corvane is hiding behind that list. Small boats land at night on the beach south of it. Rifles, ammunition, rocket launchers, field radios, drones and dressings are stacked on pallets, in six places, and go out again to whoever pays. None of it has to do with Nightjar. It pays the wages of the men who guard it. About twenty of them are in there, with a marksman on top of the arch and another in the steel tower to the south-west. Silas Renn keeps the trade going from the old cistern, where the computer is. He hardly ever comes out of it. Anvil wants him alive: he knows every buyer by name.',
    tasks: {
      hack: ['Copy the shipping manifest', 'In the old cistern, the long stone vault with earth on its roof, west of the main street. It is the darkest place in the city. What came in, where it came from, and who it is meant for.'],
      track: ['Tag the arms shipments', 'Six loads of crates on pallets. One tracker beacon on each, so that BANDIT can find them all in the dark and carry them off before Corvane does.'],
      boss: ['Capture Silas Renn', 'HVT 6. Sold weapons to both sides of three wars. He walks up and down in the cistern, by the computer. Hold him up from behind and tie his hands. If he sees you first, get close and keep your gun on him: he is a salesman, and he will not die for it.'],
      hold: ['Secure the ruins for BANDIT', 'Clear out every Corvane guard. BANDIT is short of everything, and these crates would change that. Once it is quiet they move in and stay.'],
    },
    gain: 'BANDIT is resupplied: their mortars fire forty rounds for each call instead of thirty, and the men they send for an ambush stay in the fight half as long again.',
    word: 'No mortars on this one. BANDIT will not fire on the ruins, and neither will we. But there is a wall to crouch behind every five metres, grass to lie in, and a hill to the north-west to look down from. Use them.',
    net: {
      go: [[2, 'Two thousand years old, and somebody parked a truck in it.'], [2, 'Cover everywhere. For them as well. Go slow round the corners.']],
      hack: [['R', 'Anvil, shipping manifest is on its way to you.'], ['A', 'Receiving. Reaper, there are serial numbers in here. Someone in Veyra needs to see these.']],
      track: [['R', 'Bandit, Reaper. All six loads are tagged.'], ['B', 'We have six signals, Reaper. Clear. We\'re bringing trucks.']],
      boss: [['R', 'Anvil, Renn is in zip ties. Unhurt, more or less.'], ['A', 'Good work, Reaper. He has a lot of names to give us.']],
      hold: [['R', 'Bandit, Reaper. The ruins are quiet. Come and get it.'], ['B', 'On our way, Reaper. We\'ll be careful with the old stones.']],
      done: [['B', 'Reaper, Bandit. The first truck is loaded. My mortar crews want to shake your hand.'], [2, 'Tell them to aim straight. That\'ll do.']],
    },
    debrief: [
      'BANDIT holds the ruins and is emptying them load by load. Their mortar crews have stopped counting rounds.',
      'They knew the crates. The serial numbers in the manifest belong to Veyra\'s own army depots: written off as scrap over two years, signed for by officers in Port Asher, and sold on from here. BANDIT came ashore with half the ammunition it had asked for, and was told that there was no more. Now they know where it went.',
    ],
  },
  [REDWATER]: {
    tag: 'OPENCAST WORKINGS // SOUTH COAST', chief: 'Joost Harrow',
    sit: 'An open copper mine on the south coast, shut for thirty years. The hole is a hundred and twenty metres across and goes down in three steps. Corvane has the crusher running and two containers of explosives on the rim, but nobody has fired a shot at the rock in weeks, and not one ton of copper has left this island. When Corvane seized the Ironwake oil platforms two years ago, it told Veyra that the crews had been sent home. Nineteen of them never arrived. Three weeks ago a drone pass showed fresh earth on the floor of this mine. Joost Harrow runs the site from the office on the north-east rim.',
    tasks: {
      photo: ['Photograph the evidence', 'Two places on the floor of the mine. Take pictures of whatever is there, and touch nothing. Nineteen families have been told to wait for a phone call.'],
      hack: ['Copy the mine records', 'On the console in the site office. They pay by the hour here, so somebody wrote down who worked, when, and at what.'],
      store: ['Destroy the explosives store', 'Two red containers on the south-west rim. They mean to bring the west wall down on that floor and be done with it. The holes are drilled and wired. Without the explosives they stay empty.'],
      boss: ['Eliminate Joost Harrow', 'HVT 5. He ran security on the platforms the week the crews disappeared. Now he runs the hole.'],
    },
    word: 'The crusher runs day and night. Close beside it, footsteps and suppressed shots do not carry far. Use that.',
    net: {
      go: [[2, 'All that machinery, and not one ore truck on the road.'], [2, 'Stay near the crusher when we shoot. It\'ll cover us.']],
      photo: [['R', 'Anvil, pictures are on their way. It\'s the rig crews. Their bags, their coveralls, their life jackets. All of them.'], ['A', 'We have them, Reaper. Take your time.'], [2, 'They burned the papers in a drum and left the bags where they fell.']],
      hack: [['A', 'Records received. There is a night shift in here with nineteen names on it, and no morning.']],
      store: [['R', 'Anvil, the explosives are gone. That wall is staying where it is.'], ['A', 'Good copy. Then they can be brought up properly.']],
      boss: [['R', 'Anvil, jackpot. Harrow is dead.'], ['A', 'Copy jackpot.']],
      done: [['B', 'Reaper, Bandit. We\'ve seen the pictures. My brother-in-law worked on Bravo.'], [2, 'I\'m sorry, Bandit.'], ['B', 'Leave the lights on down there. We\'re coming to get them.']],
    },
    debrief: [
      'Nineteen men and women of the Ironwake crews are at the bottom of Redwater Copper Mine. They were brought ashore the night the platforms were taken, and shot before morning. BANDIT is bringing them up one at a time, by name.',
      'The records show the order and the hour. They also show that the west wall was to be blown down over the grave this week. In a few days there would have been nothing to find, and nobody left to ask.',
    ],
  },
  [HOLLOW]: {
    tag: 'UNDERGROUND COMMAND BUNKER // SUNSCAR COAST', chief: 'Major Drago',
    sit: 'A walled compound on a desert cape in the south-east, and most of it is under your feet. An air raid bunker was cut into the rock here decades ago. Corvane has reopened it: two operations rooms, an armoury, stores, bunks and a depot, ten metres down along two tunnels. There are four ways in. The ramp behind the gate leads to the great doors, and everyone watches it. On the concrete roof there is a hut with two flights of stairs and a hooded air shaft with a long ladder. In the cliff on the sea side, a smaller door opens towards the beach.',
    tasks: {
      boss: ['Eliminate Major Drago', 'HVT 4. Corvane\'s planner. He has not been seen in daylight for a month. The command room is off the west tunnel, next to the main operations room.'],
      hack: ['Copy the war plans', 'On the console in the main operations room, at the north end of the bunker. A sale does not need a war room. We want to know what comes after it.'],
      track: ['Tag the weapons cargo', 'Cases of weapons with no markings, in the depot in the middle of the bunker. Nobody on our side can say who made them. Do not blow them up: put a tracker beacon on each of the three lots, and BANDIT will recover them.'],
      array: ['Destroy the satellite dishes', 'Three of them, on the roof of the bunker. They are how it gives its orders.'],
    },
    word: 'Four ways in means four ways out for them too. The men down there will not come up to help the yard, whatever happens: they dig in and wait for you, room by room. Cut the power and they are blind. You have night vision and they do not.',
    net: {
      go: [[2, 'Ten metres of rock, one tunnel after another, and they know every corner of it.'], [2, 'Kill the lights before we go down. Then it\'s our house.']],
      boss: [['R', 'Anvil, jackpot. Drago is dead.'], ['A', 'Copy jackpot.']],
      hack: [['A', 'Plans received. Reaper, this is not a sale. It\'s an invasion.']],
      array: [['A', 'Their uplink is gone. Nobody outside is taking orders from that bunker now.']],
      done: [[2, 'Peacekeepers. They were going to gas a city and then turn up as the good guys.'], ['A', 'Not any more, Two.']],
    },
    debrief: [
      'The bunker is silent and all three beacons are live. BANDIT is on the way for the cargo. Drago never got a message out.',
      'His plans begin the morning after an attack on the Veyran coast. Six hours later Corvane lands as a peacekeeping force that nobody asked for, in white vehicles and unmarked kit, to restore order. There is no date for leaving.',
      'They give no name for whoever built those weapons, only a delivery date: the second shipment was due next month. Now we will be watching for it.',
    ],
  },
  [NEREID]: {
    tag: 'COVERT MEDICAL SITE // WEST COAST',
    sit: 'From the air it is nothing: one small landing stage off the west coast, a hut, a crane and three bored guards. But supply boats leave four times more there than three men can eat. Thirty metres under the stage, a hatch is set into the sea bed. Below it lies Nereid Station, six floors cut down into the rock. It was built to treat divers. Corvane runs it as a containment laboratory: a haemorrhagic virus is being made into a weapon there, together with the only serum against it, and both are tested on prisoners. It is under the sea for one reason. If the virus ever gets out, they open the valves and the sea buries it, along with everyone inside. The only way in is the way their divers use. Go down to the hatch, through the flooded shaft, and into the lock at the end of it, which pumps itself dry around you.',
    tasks: {
      hack: ['Copy the trial records', 'On the console in the control room, one floor down from the lock. Names, dates, results. Somebody is going to answer for this, and that starts with a list.'],
      sample: ['Take the virus samples', 'A sealed green case on the bench in the cold store, two floors from the bottom. It holds the strain and the serum. Our doctors need both to make a vaccine.'],
      flood: ['Flood the station', 'Use their own last resort. Three big wheels in the pump hall on the lowest floor hold back the sea. Open all three and get out: up the stairs if you are quick, or let the water lift you up the well. The lock gives way when the water reaches it.'],
    },
    word: 'Every man down there keeps to his own floor, so take them one at a time. Touch nothing on the containment floor. And once those wheels are open, nobody can shut them again.',
    net: {
      go: [[2, 'Boats full of rations, and three bored men on deck. So who is eating the rest?'], [2, 'Check your seals. I don\'t want to find out the hard way.']],
      hack: [['A', 'Records received. There are names in here, Reaper. Forty-one of them.']],
      done: [['R', 'Anvil, we\'re out. The station is under water.'], ['A', 'Copy. Is anybody else coming up?'], [2, 'Negative. There was nobody left to bring.']],
    },
    debrief: [
      'Nereid Station is under water, all six floors of it. Thirty metres of sea have done what it was built to do.',
      'The records name forty-one people who were brought in, and none who left. We are finding their families. The plan was to let it loose in a city, wait, and sell the serum to whoever was still standing. The first shipment was three months away. The case is on its way to a military hospital, and there will be a vaccine.',
    ],
  },
  [SHRIKE]: {
    tag: 'NAVAL SUPPLY SHIP // SOUTH-WEST ANCHORAGE',
    sit: 'CGV Shrike, 130 metres, grey splinter paint, no flag. She keeps Kestrel alive. Every round, ration and spare part on this island came in over her deck, and the armed boats that patrol these waters are fuelled and crewed from her. With her guns manned and her engines turning, nothing we have could get near her. This week it can. She is lying at anchor off the south-west coast with her starboard main engine stripped down, no radar turning, and most of her company ashore. Twenty men are aboard. She cannot move and she cannot see. The yard party has her engine back together in two days, so this is the window.',
    tasks: {
      hack: ['Copy the sailing orders', 'On the console in the communications room, the forward room of 01 deck, on the starboard side. Two decks up from the hold by the one stairwell amidships. We want her orders and her cargo list before she goes down with them.'],
      scuttle: ['Scuttle the ship', 'Three charges in the main engine room, aft of the bulkhead on 2 deck: one on each main engine and one on the sea suction. They share one clock. The third one starts it, and you have 45 seconds.'],
    },
    after: { scuttle: 'hack' },
    word: 'Go in by boat or swim it. Come up from astern: two boarding ladders on the transom, port and starboard, with cargo stacked at the head of each. Below she is three decks of three big rooms, one behind the other, with the stairwell in the middle one. Clear by deck, comms room first. Your way out of the engine room is aft through the mission bay, up the hatch to the flight deck and over the stern. The magazine is forward on 2 deck and it is full. Be a hundred metres off when it goes.',
    net: {
      go: [[2, 'That\'s a lot of ship for two guys.'], [2, 'Come in on her stern, engine low. Nobody watches the end they\'re not sailing towards.']],
      hack: [['R', 'Anvil, Reaper. Comms room is secure. Sending you her orders.'], ['A', 'Orders received. Engine room next, Reaper. Put her on the bottom.']],
      done: [['R', 'Anvil, Shrike is down. Broke her back and sank at her anchor.'], ['A', 'We saw the flash from here. Good work, both of you.'], ['B', 'Reaper, Bandit. Half my lads just stood up to look. You could read a map by it.']],
    },
    debrief: [
      'Shrike lies in two pieces on the bottom, forty-five metres down. Nothing of her shows. The garrison has lost its supply line, and patrol boats that are lost will not be replaced.',
      'Her cargo list has white containers marked as relief aid: rice on the top layer, mortar bombs under it. Her orders give her one voyage after the repair, into the harbour of Port Asher, on the morning after an attack. She was to anchor across the entrance and let no other ship in to help.',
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
    word: 'Burn every shell on this island and those two boats can still build more. The biggest site here, and the deepest. Take your time, and send them both to the bottom.',
    net: {
      go: [[2, 'Two submarines under a dead harbour. No flag on either of them.'], [2, 'If they sail, all of this was for nothing.']],
      comms: [['A', 'Their command centre is off the air. Those sea doors are standing open, Reaper.']],
      hack: [['A', 'Berth plans received. The tunnel starts in the dock, under the red shed.']],
      done: [['R', 'Anvil, Reaper. Both boats are on the bottom.'], ['A', 'Copy, both boats. Nobody is ever going to make that again.']],
    },
    debrief: [
      'Both submarines are wrecks, and the formula and the precursor went down with them. Their own service denies having lost any. Nobody will be making Nightjar again.',
    ],
  },
};

export const FINALE = {
  title: 'Mission Complete',
  body: [
    'Fifty-six of fifty-six shells destroyed, confirmed by serial number. Varga, Keller, Rusk, Drago and Harrow are dead. Both submarines are on the bottom, Shrike lies broken at her anchor, and the sea has Nereid.',
    'In Port Asher, four hundred thousand people got up this morning and went to work. Nobody is ever going to tell them.',
    'The first aircraft into Kestrel landed at Camp Halberd. The Veyran recon team lined the ramp, all nine of them alive. Captain Reyes asked if he could take a corner of the litter. Marcus Hale went aboard first, then Owen Whitlock. Nobody gave an order, and nobody on that field was sitting down.',
    'There will be no press release. The file will be sealed, and the word that was missed will be on its first page. The last line will say that a team of four went ashore on Kestrel, and that all four came home.',
  ],
  sign: `${HANDLER}: Reaper One, Reaper Two, your bird is two minutes out. Mark your position. Come home.`,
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
