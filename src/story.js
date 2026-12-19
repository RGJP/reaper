// The story behind the fighting: why REAPER is on Kestrel, why each base matters, and what each one
// liberated turns up. The bases can be taken in any order, so the plot moves on with how many have
// fallen, not which: every debrief reveals the next piece, and the few lines that depend on a
// particular base (Voss, the radar, the airfield) check whether it has fallen yet.

export const OP = 'OPERATION SCYTHE';

export const INTRO = {
  tag: `${OP} // KESTREL ISLAND // DAY 19`,
  title: 'Insertion',
  body: [
    `Nineteen days ago Ironclad Group, the private military company hired to guard Arden Dynamics' weapons test range on Kestrel, turned on its client. They cut the island's links to the outside, confined its 600 residents to their villages and took control of the range.`,
    `In Arden's hangars were 300 airframes of WREN, a prototype swarm of autonomous loitering munitions. Ironclad's commander, Colonel Marcus Voss, means to sell it.`,
    `A surface-to-air missile umbrella keeps aircraft out, and there are civilians everywhere, so an air strike is out of the question. A team would be seen. One operator might not.`,
    `You are REAPER, Task Force SCYTHE, delivered ashore by swimmer vehicle before dawn. Your handler is LANTERN. Take Ironclad's bases apart one at a time, find out who is buying WREN, and make sure it never leaves the island.`,
  ],
  sign: 'LANTERN: No backup and no extraction until the SAMs are down. Make every round count.',
};

// What each objective is for, unless a base says otherwise.
const WHY = {
  boss: 'An Ironclad officer runs this site. Take them out and the garrison loses its head.',
  hack: 'The site terminal holds what we need: rotas, radio keys, records. Copy it onto your phone.',
  heli: 'The attack helicopter hunts anything moving in the open. Ground it for good.',
  radar: 'The radar watches the sea and the sky for Ironclad.',
  sam: 'The SAM launcher keeps coalition aircraft away from Kestrel.',
  ammo: 'The munitions here resupply the patrols. Blow them and the patrols go short.',
  fuel: 'The tanks hold aviation fuel and diesel for the whole island.',
  rescue: 'Ironclad keeps prisoners caged here. Cut the padlock, and tell them to stay down until the base has fallen.',
};

export const BASES = {
  'Camp Halberd': {
    tag: 'FORWARD OPERATING BASE // GREENWOOD',
    sit: `Ironclad's main base in Greenwood and the hub for every patrol in the south. Major Ilse Brandt, Voss's operations officer, runs the occupation from its headquarters.`,
    why: {
      boss: 'Brandt plans every patrol and checkpoint on the island. Without her the garrisons stop working together.',
      hack: `The HQ terminal holds the patrol schedules and today's radio keys.`,
      heli: 'Halberd\'s attack helicopter flies the coast at dawn. Ground it before it finds you.',
      rescue: 'Arden\'s security staff who refused to join Ironclad are caged behind the HQ. Get them out.',
    },
    lantern: 'Halberd is close to your landing beach. Hit it first and they will be chasing shadows for days.',
  },
  'Timberline Depot': {
    tag: 'LOGISTICS DEPOT // GREENWOOD',
    sit: `The island's supply yard. Everything Ironclad eats, shoots or ships goes through these containers, and Arden's freight manifests were moved here after the takeover.`,
    why: {
      ammo: 'This is the munitions store for every garrison in the north. Without it they will soon be short.',
      hack: 'The shipping records will show how WREN is being crated and who is coming to collect it.',
    },
    lantern: 'Follow the paperwork. Someone is paying for those crates.',
  },
  'Ridgeway Relay': {
    tag: 'RADIO RELAY // GREENWOOD',
    sit: `A hilltop relay passing Ironclad's radio traffic between the south and the snowfields. Every order Voss sends north goes through this mast.`,
    why: {
      hack: 'Copy the encryption keys and we can listen to every Ironclad net on the island.',
      ammo: 'The cache here supplies the patrols on the ridge roads.',
    },
    lantern: 'Get me those keys and I will be in their ears for the rest of the operation.',
  },
  'Station Whiteout': {
    tag: 'EARLY-WARNING RADAR // FROSTPEAKS',
    sit: `Arden's long-range radar, now Ironclad's eyes over the sea and sky. While it turns, nothing comes near Kestrel without Voss knowing.`,
    why: {
      radar: 'Blind it and the coalition can bring ships and aircraft within range unseen.',
      hack: 'Its contact logs will show which ship or aircraft Ironclad has been watching for.',
    },
    lantern: 'Blind that radar and the sea is ours. Cold up there, REAPER. Keep moving.',
  },
  'Glacier Outpost': {
    tag: 'OBSERVATION POST // FROSTPEAKS',
    sit: 'It overlooks the northern pass and the only cliffs where a landing party could come ashore. Voss put it there to stop exactly what we are planning.',
    why: {
      hack: 'Take the sentry logs and the rota for the high ground. They will show any gaps in their watch.',
      ammo: 'The stockpile here keeps the snow patrols armed.',
    },
    lantern: 'Clear the pass and a relief force has somewhere to land once this is over.',
  },
  'Dustline Airfield': {
    tag: 'AIRFIELD // SUNSCAR DESERT',
    sit: 'The only runway on Kestrel and the obvious way to fly WREN out. Captain Dale Rourke, a former cargo pilot, runs Ironclad\'s air wing from here.',
    why: {
      boss: 'Rourke is the only Ironclad officer qualified to fly the cargo out. Without him the runway is useless to them.',
      heli: 'The helicopter flies escort for any cargo flight. Destroy it on the pad.',
      hack: 'Flight plans, buyer call signs, landing slots. Take everything.',
    },
    lantern: 'If WREN leaves Kestrel, it leaves from that runway. Shut it down.',
  },
  'Murkwater Fuel Depot': {
    tag: 'FUEL DEPOT // MURKMIRE',
    sit: 'Aviation fuel and diesel for the whole island, hidden in the swamp away from the main roads. The helicopters, generators and trucks all run on it.',
    why: {
      fuel: 'Burn the tanks and their helicopters stay grounded while the generators run dry.',
    },
    lantern: 'It will be a big fire. Be well clear before it goes.',
  },
  'Fort Copper Ridge': {
    tag: 'COMMAND FORT // EMBERWOOD',
    sit: 'Voss\'s stronghold, the old coastal fort above Emberwood, guarded by his most loyal men and the island\'s SAM battery.',
    why: {
      boss: 'Colonel Marcus Voss. Kill him and Ironclad has no one left to give orders, or to close the sale.',
      rescue: 'Voss keeps his most valuable hostages close: Arden engineers he means to sell along with WREN.',
      sam: 'This launcher is the SAM umbrella over Kestrel. Destroy it and air support and extraction become possible.',
    },
    lantern: 'This is the one that matters. Voss will not go quietly, and neither will his men.',
  },
  'Amberleaf Checkpoint': {
    tag: 'ROAD CHECKPOINT // EMBERWOOD',
    sit: 'It controls the western road. Residents of Bogwater and the outlying farms are stopped, searched and sometimes taken away here.',
    why: {
      hack: 'The detainee lists will tell us who Ironclad is holding and where.',
      rescue: 'Residents taken at the checkpoint are caged here. Cut them loose.',
      ammo: 'The munitions here arm the road patrols and convoy crews.',
    },
    lantern: 'The people here have had three weeks of this. Give them their road back.',
  },
};

// What the k-th liberation turns up (k = 1..8; the last base gets the finale instead).
// gone(name) says whether that base has fallen already.
const BEATS = [
  (gone) => `The intel confirms it: Voss cancelled Arden's security contract the day before the takeover. This was planned months in advance, not a contract dispute.`,
  (gone) => `We followed the payment. Forty million euros sit in escrow with Meridian Maritime, a shell company. The buyer is a broker, which means WREN could be sold on to anyone.`,
  (gone) => `Not all of WREN is still crated. Ironclad technicians are reflashing the swarm's control nodes with their own keys. Once that is finished, Arden can no longer shut it down remotely.`,
  (gone) => `Radio traffic keeps mentioning TIDEWATER, a cargo ship due off the coast within days. ${gone('Station Whiteout') ? 'With the radar down, Voss will be handing over blind.' : 'Voss needs the radar at Station Whiteout watching the sea for the handover.'}`,
  (gone) => `Ironclad is cracking. We are picking up desertions and arguments on their nets. ${gone('Fort Copper Ridge') ? 'With Voss dead, his officers are fighting over who gets paid.' : 'Voss has pulled his most loyal men in close at Fort Copper Ridge.'}`,
  (gone) => `We have a friendly on the inside. Dr. Nadia Okafor, Arden's lead engineer, is alive and being forced to work on the nodes. She has been slipping corrupted keys into every batch. WREN is useless to the buyer if we keep up the pace.`,
  (gone) => `TIDEWATER has turned back. ${gone('Dustline Airfield') ? 'With the airfield shut and' : 'With'} Ironclad bleeding, the buyer has got cold feet. The money has gone and Ironclad's remaining men know it. Expect them to fight like they have nothing to lose.`,
  (gone) => `One base left. Whatever is left of Ironclad is dug in there. Finish it, REAPER.`,
];

export const FINALE = {
  title: 'Kestrel Liberated',
  body: [
    'The last Ironclad garrison has fallen. Coalition helicopters are crossing the coast now that the SAM umbrella is gone, and the residents are coming out of their villages.',
    'Every WREN airframe and control node has been accounted for. Dr. Okafor is safe and on her way home. Voss is dead, and the Meridian Maritime money trail is with the investigators.',
    'Officially, Task Force SCYTHE was never here.',
  ],
  sign: 'LANTERN: Good work, REAPER. Bird inbound to the airfield. Go home.',
};

export function beat(k, gone) { return BEATS[Math.max(0, Math.min(BEATS.length - 1, k - 1))](gone); }
export function why(base, kind) { const s = BASES[base]; return (s && s.why[kind]) || WHY[kind] || ''; }
