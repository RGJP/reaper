// The story: one operation, nine sites taken in order. Each site turns up what leads to the next,
// so the chain is fixed: CHAIN is the order, and each site's debrief says why the next one is next.
// What the text promises the game does: hacking a terminal marks the garrison on the map, the relay
// going down slows their reinforcements, burning the fuel keeps their helicopters on the ground, and
// the prisoners cut loose run for it.

export const OP = 'OPERATION KINGFISHER';
export const HANDLER = 'KITE';

export const CHAIN = [
  'Amberleaf Checkpoint', 'Ridgeway Relay', 'Station Whiteout', 'Glacier Outpost', 'Fort Copper Ridge',
  'Timberline Depot', 'Camp Halberd', 'Murkwater Fuel Depot', 'Dustline Airfield',
];

export const INTRO = {
  tag: `${OP} // KESTREL ISLAND // 03:40 LOCAL`,
  title: 'Insertion',
  body: [
    `Kestrel is a fishing island of nine hundred people, forty kilometres off the coast. For six years its port and old airstrip have been guarded by Corvane Group, a private security company working for the firm that leases them.`,
    `Eleven days ago a team of four inspectors from the Arms Control Directorate came to look at the container yard. They had been tipped off that Corvane was moving stolen weapons through the port: sixty shoulder-fired anti-aircraft missiles, and a vehicle launcher, taken from an army depot on the mainland. Corvane took the inspectors at gunpoint, shut down the island's phone mast and closed the roads.`,
    `Nobody can fly in. Corvane has set the stolen launcher up at Fort Copper Ridge and watches the sky through the radar at Station Whiteout. A helicopter assault would be shot down, and the inspectors would be the first to die.`,
    `You are REAPER. A boat put you ashore on the west coast an hour ago, a short walk from Corvane's checkpoint on the coast road. Work inland one site at a time: find the inspectors, account for every missile, and open the sky so the recovery force can come in.`,
  ],
  sign: `${HANDLER}: Nobody knows you are here yet. Keep it that way for as long as you can.`,
};

// Per site: the briefing (tag, situation, the objectives with their label and reason, the handler's
// word) and the debrief, which is what clearing it turned up and why the next site is next.
export const SITES = {
  'Amberleaf Checkpoint': {
    tag: 'ROAD CHECKPOINT // WEST COAST',
    sit: `Corvane's checkpoint on the coast road. Everyone moving between the farms and the port is stopped and searched here, and the islanders who argued are in a cage out the back. It is a small post: a handful of guards and one radio.`,
    tasks: {
      rescue: ['Free the detained islanders', 'Three islanders have been caged here for refusing to hand over their boats. They know who came down this road, and when.'],
      hack: ['Download the checkpoint log', 'The guards log every vehicle they wave through. The inspectors were moved somewhere after they were taken; the log will say which way.'],
    },
    kite: 'Small place, good place to start. Take your time and watch the rounds the guards walk.',
    debrief: [
      'The islanders saw the inspectors go through in a white van on the night they were taken, between two Corvane trucks, heading inland. The log agrees: both trucks were signed out to Ridgeway Relay.',
      'Every Corvane radio on the island talks through the relay on that hill. Copy its keys and we will hear everything they say about the inspectors.',
    ],
  },
  'Ridgeway Relay': {
    tag: 'RADIO RELAY // GREENWOOD HILLS',
    sit: 'A radio mast on a hilltop above Greenwood. Every Corvane radio on the island talks through it, and some of the stolen missiles are stored under the netting by the mast.',
    tasks: {
      hack: ['Copy the radio keys', 'With the keys we can listen to every Corvane net from the boat.'],
      relay: ['Destroy the relay transmitter', 'Only once the keys are copied. With the relay down their sites cannot call each other, and when an alarm goes, help takes a good deal longer to arrive.'],
      ammo: ['Destroy the missile crates', 'Corvane has spread the stolen missiles over its sites, so that no single strike gets them all. Twelve are in the crates here.'],
    },
    after: { relay: 'hack' },
    kite: 'Keys first, then the transmitter. Blow it before you have the keys, and they will change them.',
    debrief: [
      'We are in their nets, and they think the relay failed on its own. Two things came out of the first hour of listening. The four inspectors have been split up, so that no one raid can free them all. And the radar at Station Whiteout, up in the Frostpeaks, is watching the sky and passing what it sees to the launcher crew.',
      'Blind that radar, and anything we fly at the launcher is not seen until it is already overhead.',
    ],
  },
  'Station Whiteout': {
    tag: 'RADAR STATION // FROSTPEAKS',
    sit: 'A weather radar high in the Frostpeaks that Corvane has turned into its eyes on the sky. Anything flying towards Kestrel shows on its screens minutes before anyone could see or hear it.',
    tasks: {
      radar: ['Destroy the radar', 'Without the radome the launcher crew gets no warning: they will see an aircraft only when it is already overhead.'],
      hack: ['Download the radar logs', 'The logs show what Corvane has been watching for, and whom it talks to over the satellite link.'],
    },
    kite: 'Cold up there, and they can see a long way. Come in low, through the rocks.',
    debrief: [
      'The satellite logs show who is buying: a broker using the name SALTMARSH, who is sending a cargo plane to the airstrip at Dustline once the missiles are crated.',
      'Since the radar went quiet the talk on their nets has been about you. They know someone is on the island. And we have our first inspector: Daniel Reyes is being held at Glacier Outpost, on the pass east of here.',
    ],
  },
  'Glacier Outpost': {
    captives: 1, // Reyes, and nobody else
    tag: 'OBSERVATION POST // NORTHERN PASS',
    sit: 'A small post watching the only road over the mountains. Corvane holds Daniel Reyes here, as far from the coast as the island goes, with eight more of the missiles waiting for a truck.',
    tasks: {
      rescue: ['Free Daniel Reyes', 'Reyes is alone in the cage. Cut him out; he will make his own way down to the boat.'],
      ammo: ['Destroy the missile crates', 'Eight missiles are crated here for the trip to the depot. Make sure they never get there.'],
    },
    kite: 'They are expecting trouble now. Count the guards before you go in.',
    debrief: [
      'Reyes is out and on his way to the boat. He says the two women on the team, Hanna Lind and Grace Obi, were driven to Fort Copper Ridge, where the launcher is.',
      'That is deliberate: nobody will bomb a launcher with hostages tied up next to it. It has to be done on foot, and that means you.',
    ],
  },
  'Fort Copper Ridge': {
    captives: 2, // the cage holds as many as the objective names (see Prisoners): Lind and Obi
    tag: 'MISSILE SITE // EMBERWOOD',
    sit: 'An old hill fort above Emberwood, with the stolen launcher parked in its yard behind sandbags. Lind and Obi are in a cage nearby. The best guards on the island are here.',
    tasks: {
      sam: ['Destroy the missile launcher', 'This launcher keeps every aircraft away from Kestrel. Put a charge on it and the sky is open.'],
      rescue: ['Free Lind and Obi', 'They are kept beside the launcher so that nobody dares strike it from the air. Get them out of the cage.'],
    },
    kite: 'This is the site they care about most. Slow is smooth, REAPER.',
    debrief: [
      'The launcher is burning and the sky is open. Our helicopters can fly now, but not yet: Major Anika Strand holds the team leader, Miriam Osei, at Camp Halberd, and has told her men to shoot her if an aircraft comes near.',
      'Lind says the rest of the missiles went to the depot at Timberline to be crated for the plane. Get there before they leave.',
    ],
  },
  'Timberline Depot': {
    tag: 'SUPPLY DEPOT // GREENWOOD',
    sit: 'The island\'s container yard, and the reason the inspectors came. Corvane crates the missiles here for shipping.',
    tasks: {
      hack: ['Copy the shipping records', 'The records show how many missiles left the mainland, how many arrived here, and where each crate is now. Every one has to be accounted for.'],
      ammo: ['Destroy the crated missiles', 'Twenty-four missiles are stacked under the netting, ready for the plane.'],
    },
    kite: 'Records first if you can. If the count does not add up, we need to know where the rest went.',
    debrief: [
      'The count adds up. Sixty missiles came over from the mainland, and you have destroyed forty-four. The last sixteen were loaded on a truck for Dustline Airfield yesterday.',
      'Before the airfield there is Camp Halberd, Corvane\'s headquarters, where Strand holds Osei.',
    ],
  },
  'Camp Halberd': {
    tag: 'CORVANE HEADQUARTERS // GREENWOOD',
    sit: 'Corvane\'s main camp, in the middle of the island. Major Anika Strand, its operations officer, runs everything from here, and the camp\'s attack helicopter sits on its pad.',
    tasks: {
      boss: ['Eliminate Major Strand', 'Strand gave the order to take the inspectors and has threatened to kill Osei. Without her, nobody coordinates the guards across the island.'],
      hack: ['Download the headquarters files', 'Strand\'s files will say when the cargo plane is due.'],
      heli: ['Destroy or steal the helicopter', 'If the alarm goes, it will be crewed and sent up to hunt you. Ground it first if you can.'],
      rescue: ['Free Miriam Osei', 'Osei is in the cage behind the headquarters with two islanders. Get them out.'],
    },
    kite: 'Their headquarters. Get Osei out and we can fly.',
    debrief: [
      'Osei is safe. Strand\'s files give the timing: the cargo plane lands at Dustline at dawn the day after tomorrow, and Corvane\'s site manager, Elias Varga, means to leave on it with the last sixteen missiles.',
      'The plane will need fuel for the flight back, and so does every Corvane helicopter. All of it is in the tanks at Murkwater, out in the swamp. Burn it.',
    ],
  },
  'Murkwater Fuel Depot': {
    tag: 'FUEL DEPOT // MURKMIRE',
    sit: 'Aviation fuel and diesel, stored in the swamp away from the roads. The tanker that would refuel the cargo plane, and the fuel for Corvane\'s helicopters, both come from here.',
    tasks: {
      fuel: ['Destroy the fuel tanks', 'Without this fuel nothing Corvane owns can fly: not the cargo plane, and not the helicopter at Dustline.'],
    },
    kite: 'That much fuel makes a big fire. Be well clear before it goes.',
    debrief: [
      'The smoke can be seen from the mainland. The cargo plane\'s pilot heard about it on the radio and turned back.',
      'Varga has nowhere left to go. He is at Dustline Airfield with his last men and the last sixteen missiles, and his helicopter has no fuel to take off: when the alarm goes there, it stays on the pad.',
    ],
  },
  'Dustline Airfield': {
    tag: 'AIRSTRIP // SUNSCAR DESERT',
    sit: 'Kestrel\'s old airstrip, out in the desert. Varga is waiting here with the last of Corvane and the last of the missiles, for a plane that is not coming.',
    tasks: {
      boss: ['Eliminate Elias Varga', 'Varga took the money, the missiles and the inspectors. He will not surrender: he knows what is waiting for him on the mainland.'],
      ammo: ['Destroy the last missiles', 'The last sixteen are crated beside the hangars. Once they are gone, every missile is accounted for.'],
      heli: ['Destroy or steal the helicopter', 'It has no fuel to fly, but it cannot be left to Corvane.'],
    },
    kite: 'Last one. Finish it.',
  },
};

export const FINALE = {
  title: 'Kestrel Secured',
  body: [
    'Dustline is quiet. The recovery force is flying in over the hills, and for the first time in two weeks the islanders are out on the roads.',
    'All four inspectors are safe. All sixty missiles are accounted for, and so is the launcher. Varga is dead, and the SALTMARSH money trail is with the investigators.',
    'Officially, nobody called REAPER was ever on Kestrel.',
  ],
  sign: `${HANDLER}: Good work, REAPER. Your ride is on the runway. Go home.`,
};

export const site = (name) => SITES[name] || null;
export function label(base, kind) { const s = SITES[base]; return s && s.tasks[kind] ? s.tasks[kind][0] : null; }
export function why(base, kind) { const s = SITES[base]; return s && s.tasks[kind] ? s.tasks[kind][1] : ''; }
