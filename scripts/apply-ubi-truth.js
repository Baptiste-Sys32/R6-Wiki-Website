#!/usr/bin/env node

// Ubisoft is the source of truth: overlays Ubisoft data on the Fandom and
// Liquipedia content. Runs last, after sync-r6-ubi-loadouts.js and
// merge-ubi-personas.js, before build-data.js. Idempotent, no network.
//   1. Operator loadouts come from Ubisoft's operator pages
//      (content/ubi-operators.json).
//   2. Ubisoft's patch notes win over its operator pages, which can lag
//      behind them (LOADOUT_NOTES, WEAPON_NOTES, WEAPON_CHANGES,
//      ABILITY_CHANGES, GADGET_CHANGES), and over stale scraped prose
//      (PROSE_FIXES).
//   3. Patches Liquipedia does not list yet come from Ubisoft's notes.
// Usage: node scripts/apply-ubi-truth.js

const fs = require('fs');
const path = require('path');

const CONTENT_DIR = path.join(path.resolve(__dirname, '..'), 'content');
const NEWS = 'https://www.ubisoft.com/en-us/game/rainbow-six/siege/news-updates/';
const NOTES = {
  'Y11S4.1': `${NEWS}1nbdKLg2LMwkBmEtiWcQMr/y11s41-patch-notes`,
  Y11S4: `${NEWS}2cTl5xJwzbwVnmhlz18dbd/y11s4-designers-notes`,
  'Y11S3.3': `${NEWS}4siIATxV2PVpuSsBbTPB1t/y11s33-patch-notes`,
  'Y11S3.2': `${NEWS}5K9s4APinlQlVsMNoMwR1Z/y11s32-patch-notes`,
  'Y11S3.1': `${NEWS}3WMly2DNZqv1GpUK9GNGm5/y11s31-patch-notes`,
  Y11S3: `${NEWS}PONCuRt8LaCr3O31NkBQb/y11s3-designers-notes`,
  'Y11S2.3': `${NEWS}2EIn06EmkAIG7su2fpITue/y11s23-patch-notes`,
  'Y11S2.2': `${NEWS}3IoMKS8f3AHlOwBQXfiytt/y11s22-midseason-patch-notes`,
  'Y11S2.1': `${NEWS}7tAny5W9p4yrHmIiH51noI/y11s21-patch-notes`,
  Y11S2: `${NEWS}2MNhboDBmsQKkWb5p8zqsg/y11s2-designers-notes`,
};
// Season launches link to the season page, which carries the full notes.
const SEASON_PAGES = { Y11S4: `${NEWS}seasons/vitalsignal`, Y11S3: `${NEWS}seasons/splitfire`, Y11S2: `${NEWS}seasons/systemoverride` };

// Loadout changes in the patch notes that the operator page does not show
// yet. Delete an entry once the page catches up (the run says when).
const LOADOUT_NOTES = {
  'r6-thorn': { slot: 'gadget', remove: 'Barbed Wire', add: 'Observation Blocker', notes: 'Y11S4.1' },
  'r6-valkyrie': { slot: 'secondary', add: 'Glaive-12', notes: 'Y11S3.2' },
};

// Attachments the notes take off one operator's version of a shared weapon.
const WITHOUT_ATTACHMENTS = {
  'r6-aruni': { 'Mk 14 EBR': ['Muzzle Brake'] }, // Y11S3
  'r6-tubar-o': { 'AR-15.50': ['Muzzle Brake'] }, // Y11S3
};

// Base stats from the patch notes (damage is per hit).
const WEAPON_NOTES = {
  'Commando 9': { damage: 38, notes: 'Y11S3.3' },
  M1014: { damage: 30, notes: 'Y11S3.1' },
  'SPAS-15': { damage: 26, notes: 'Y11S3.1' },
  'CSRX 300': { damage: 135, notes: 'Y11S3' },
  'SMG-12': { damage: 16, notes: 'Y11S3' },
  'AR-15.50': { damage: 59, notes: 'Y11S3' },
  'Mk 14 EBR': { damage: 56, notes: 'Y11S3' },
  SPSMG9: { damage: 35, notes: 'Y11S3' },
  ACS12: { damage: 45, notes: 'Y11S4' },
  TCSG12: { damage: 50, notes: 'Y11S4' },
  'MBZ-19': { damage: 33, reload: '3.4s', notes: 'Y11S4' },
  XK23: { damage: 49, reload: '3.5s', notes: 'Y11S2' },
};

// Changes shown on the pages: version -> values, newest version first. A
// value a later patch replaced is left out of the older version.
const FIRE = 'Fire damage: 14 HP (was 12).';
const ABILITY_CHANGES = {
  'r6-ace': { 'Y11S3.3': ['Second charge deployment time: 1.1 seconds (was 1).'] },
  'r6-aruni': {
    'Y11S3.3': ['Surya Gate overload: 28 seconds (was 30).'],
    Y11S3: ['Her Mk 14 EBR can no longer equip the Muzzle Brake.'],
  },
  'r6-ash': { 'Y11S2.1': ['Breaching Round explosive damage range: 2.2 m (was 2 m).'] },
  'r6-brava': { 'Y11S3.3': ['Kludge Drone cooldown after a missed shot: 0.9 seconds (was 1).'] },
  'r6-buck': { 'Y11S3.1': ['Skeleton Key total ammo: 36 (was 31).'] },
  'r6-capit-o': { 'Y11S3.2': ['Delay between fire expansions: 0.9 seconds (was 1).', FIRE] },
  'r6-castle': { 'Y11S3.1': ['Melee hits to destroy an Armor Panel: 10 (was 9).'] },
  'r6-clash': { 'Y11S3.2': ['Slowdown on enemies who retreat: 10% (was 5%).'] },
  'r6-deimos': { Y11S2: ['Wait before tracking an identified enemy: 4 seconds (was 5).'] },
  'r6-denari': { 'Y11S3.3': ['T.R.I.P. Connector damage: 22 HP (was 20).'] },
  'r6-doc': {
    Y11S4: ['One Teammate Patch can be active at a time.', 'Self-heal from 0 to 100 HP: 5 seconds.', 'Self-revive: 4 seconds, back to 100 HP.', 'Remote revive for teammates: 2.1 seconds.'],
  },
  'r6-dokkaebi': {
    'Y11S3.2': [FIRE],
    Y11S3: ['The Jegeo Payload needs a constant connection to the target; breaking it cancels the upload.', 'The tablet stays active during the upload.'],
    'Y11S2.2': ['Cooldown: 14 seconds per target (was 7 seconds for all targets).'],
    Y11S2: ['Starts with 1 charge, holds up to 5, and gains one every 25 seconds.', 'Needs an identified Operator as its target and lasts 7 seconds.', 'A phone that is not reset in time explodes for 40 HP and leaves fire for 5 seconds.', 'Hacks cameras at any range, for 20 seconds.'],
  },
  'r6-echo': { Y11S3: ['Sonic Burst refill: 15 seconds (was 16).'] },
  'r6-fenrir': { 'Y11S3.1': ['Gas reaches its maximum range in 1.9 seconds (was 2).'] },
  'r6-finka': { 'Y11S2.1': ['Adrenal Surge cooldown: 18 seconds (was 20).'] },
  'r6-flores': {
    'Y11S4.1': ['Reaches maximum speed in 2.2 seconds (was 11).', 'Maximum environment destruction range: 4 m (was 3 m).', 'Maximum damage range: 2 m (was 1.5 m).'],
    'Y11S3.3': ['Self-destruction time: 11 seconds (was 10).'],
  },
  'r6-fuze': { 'Y11S2.3': ['Breaching time on reinforced surfaces and Armor Panels: 1.75 seconds (was 2).'] },
  'r6-goyo': { 'Y11S3.2': [FIRE] },
  'r6-gridlock': {
    Y11S2: ['Carries 3 Trax Stingers (was 4).', 'Stepping on a Trax causes limping for 10 seconds.', 'Spike health: 35 HP (was 1).', 'Canister throw time: 0.40 seconds (was 0.45). First Trax deploy delay: 0.40 seconds (was 0.45). Deploy time: 0.45 seconds (was 0.5).'],
  },
  'r6-hibana': { 'Y11S2.3': ['X-Kairos detonation timer: 3.8 seconds (was 4).'] },
  'r6-iq': { 'Y11S2.1': ['Electronics Detector range: 22 m (was 20 m).'] },
  'r6-j-ger': { 'Y11S2.2': ['Now 3 Speed and 1 Health (was 2 and 2).'] },
  'r6-jackal': { 'Y11S3.3': ['Eyenox range: 15 m (was 12 m).'] },
  'r6-kali': { Y11S3: ['Switching to or from the V-Lance no longer cancels aiming down sights.'] },
  'r6-kapkan': { Y11S3: ['Entry Denial Device damage: 62 HP (was 60).'] },
  'r6-lesion': { 'Y11S2.2': ['Gu Mine refill: 25 seconds (was 30).'] },
  'r6-lion': { Y11S3: ['Scan warning: 1.4 seconds (was 1.5).'] },
  'r6-maestro': { 'Y11S3.1': ['Evil Eye battery: 9 seconds (was 8).'] },
  'r6-maverick': { 'Y11S2.3': ['Breaching Torch canister: 160 (was 144), 320 in total (was 288).'] },
  'r6-melusi': { 'Y11S2.2': ['Banshee area of effect: 4.3 m (was 4 m).'] },
  'r6-mozzie': { Y11S2: ['Pest capture range: 1.75 m (was 1.5 m).'] },
  'r6-mute': { 'Y11S2.3': ['Disruption range: 2.6 m (was 2.475 m).', 'Disruption warning range: 4.875 m (was 4.75 m).'] },
  'r6-nomad': { Y11S2: ['Airjab detection range: 3.25 m (was 3 m).', 'Her AK-74M can equip horizontal, vertical and angled grips.'] },
  'r6-noor': {
    'Y11S3.2': ['Drilling time on shields and surfaces: 1.5 seconds (was 2).', 'Guard break on a Ballistic Shield hit: 100% (was 30%).', 'Equip time: 0.4 seconds (was 0.9).', 'Impact damage against an Operator: 80 HP (was 50).', 'Damages Ballistic Shield Operators while they remove the lance.', FIRE],
  },
  'r6-oryx': { 'Y11S2.3': ['Dash recharge: 5 seconds (was 8).'] },
  'r6-osa': { 'Y11S4.1': ['Carries 3 Talon-8 Shields (was 2).'], 'Y11S3.2': ['Fewer deployment restrictions on the Talon-8 Shield.'] },
  'r6-pulse': { Y11S2: ['Cardiac Sensor scan distance: 10.5 m (was 9 m).'] },
  'r6-ram': { 'Y11S3.2': ['BU-GIs get entangled in Barbed Wire: they stop and self-destruct.'] },
  'r6-rauora': { 'Y11S2.2': ['D.O.M. Panel cooldown between shots: 1 second (was 3).'] },
  'r6-sens': { 'Y11S2.1': ['R.O.U. Projector battery: 15 seconds (was 13).'] },
  'r6-sledge': { 'Y11S3.1': ['Hammer swing: 0.8 seconds (was 1).'] },
  'r6-solid-snake': { 'Y11S3.2': ['Precision mode charges: 3 (was 4).'] },
  'r6-solis': { Y11S2: ['SPEC-IO duration, reload time and Overclock: 17 seconds (was 15).'] },
  'r6-tachanka': { 'Y11S3.2': ['New firing mode: Incendiary Grenades can trigger on impact.', FIRE] },
  'r6-thatcher': { 'Y11S2.1': ['E.G.S. Disruptor radius: 1.85 m (was 1.75 m).'] },
  'r6-thermite': { 'Y11S3.1': ['Exothermic Charge damage: 220 HP (was 200).'] },
  'r6-thorn': { 'Y11S2.1': ['Limp after a Razorbloom hit: 10 seconds (was 15).'] },
  'r6-thunderbird': {
    Y11S4: ['Starts with 4 Kóna Stations (was 3).', 'Cooldown: 10 seconds (was 15).', 'Cleanses statuses such as stunned and concussed, and protects from them for 1.5 seconds.'],
  },
  'r6-tubar-o': { Y11S3: ['His AR-15.50 can no longer equip the Muzzle Brake.'], 'Y11S2.3': ['Zoto Canister range: 3.2 m (was 3 m).'] },
  'r6-twitch': { 'Y11S2.2': ['Shock Drone laser refill: 28 seconds (was 30).'] },
  'r6-wamai': { 'Y11S2.2': ['Gains a Mag-NET every 20 seconds (was 40), up to 7 in total (was 6).', 'Activation time: 0.5 seconds (was 1.5).'] },
  'r6-zofia': {
    'Y11S2.2': ['Carries 3 Concussion and 3 Impact Grenades (was 2 of each).'],
    Y11S2: ['Now 2 Speed and 2 Health (was 1 and 3).'],
  },
};
const WEAPON_CHANGES = {
  '416-C Carbine': { 'Y11S2.2': ['Vertical recoil reduced and lateral recoil smoothed; the hardest part now starts on bullet 10 (was 8).'] },
  ACS12: { Y11S4: ['Damage: 45 (was 69).', 'Magazine: 20 bullets (was 30), 6 magazines (was 4).'] },
  'AK-74M': { Y11S2: ["Nomad's version can equip horizontal, vertical and angled grips."] },
  'AR-15.50': { Y11S3: ['Damage: 59 (was 67).', 'First shot recoil increased.', "Tubarão's version can no longer equip the Muzzle Brake."] },
  'Commando 9': { 'Y11S3.3': ['Damage: 38 (was 36).'] },
  'CSRX 300': {
    Y11S3: ['Scope magnification: 3.5x and 8x (was 5x and 12x).', 'Total ammo: 51 bullets (was 36).', 'Pump time: 0.8 seconds (was 1).', 'Recoil and hip fire spread increased.'],
  },
  'Glaive-12': { 'Y11S3.2': ["Added to Valkyrie's loadout."] },
  M1014: { 'Y11S3.1': ['Damage: 30 (was 28).'] },
  M762: { Y11S4: ['Vertical and horizontal recoil reduced on controller.'] },
  'MBZ-19': { Y11S4: ['New weapon for Jäger, Thunderbird and Warden.', 'Total ammo: 192 bullets (3 magazines of 64).'] },
  'Mk 14 EBR': { Y11S3: ['Damage: 56 (was 60).', 'First shot recoil increased.', "Aruni's version can no longer equip the Muzzle Brake."] },
  'Reaper Mk2': { 'Y11S2.3': ['Recoil stages start later, on bullets 0, 3, 10 and 25 (was 0, 3, 7 and 13).'] },
  SC3000K: { 'Y11S2.1': ['Horizontal recoil smoothed.'] },
  'SMG-12': { Y11S3: ['Damage: 16 (was 28).', 'Magazine: 22 bullets (was 32).', 'Total ammo: 111 bullets (was 129).'] },
  'SPAS-15': { 'Y11S3.1': ['Damage: 26 (was 24).'] },
  SPSMG9: { Y11S3: ['Damage: 35 (was 33).'] },
  TCSG12: { Y11S4: ['Damage: 50 (was 75).'] },
  XK23: { Y11S2: ['New weapon for Dokkaebi, Rauora and Sens.', 'Damage with the Extended Barrel: 54.', 'Total ammo: 175 bullets (5 magazines of 35).'] },
};
const GADGET_CHANGES = {
  'barbed-wire': { 'Y11S3.2': ["Ram's BU-GIs get entangled in it: they stop and self-destruct."] },
  'bulletproof-camera': { 'Y11S2.1': ['EMP Dart explosion range: 0.75 m (was 0.55 m).'] },
  claymore: { Y11S3: ['Damage: 155 HP (was 150).'] },
  'emp-grenade': { 'Y11S2.3': ['Impact EMP Grenade range: 2 m (was 1.8 m).'] },
  'nitro-cell': { 'Y11S3.3': ['Damage: 185 HP (was 180).'] },
};

// Scraped sentences the patch notes contradict: [text, replacement].
const PROSE_FIXES = {
  'r6-finka': [['Adrenal Surge has a 10 second cooldown once activated, effectively having no cooldown between activation.', 'Adrenal Surge has an 18 second cooldown once activated.']],
  'r6-jackal': [['within 8 meters of him', 'within 15 meters of him']],
  'r6-kali': [['labled 5x and 12x in-game', 'labeled 3.5x and 8x in-game']],
  'r6-mozzie': [['in its radius of 3 meters', 'within its range of 1.75 meters']],
  'r6-thunderbird': [['goes on cooldown for 15 seconds', 'goes on cooldown for 10 seconds']],
  'r6-zofia': [['has two Impact and Concussion Grenades', 'has three Impact and three Concussion Grenades']],
  'nitro-cell': [['a maximum of 171 points of damage', 'a maximum of 185 points of damage']],
  'gonne-6': [['disable the Surya Gate for 30 seconds', 'disable the Surya Gate for 28 seconds']],
};

// Newest first, same shape and order as the Liquipedia rows.
const PATCH_NOTES = [
  { notes: 'Y11S4.1', version: '11.4.1 Patch', date: 'December 15, 2026', highlights: 'Osa & Flores Buffs Thorn Loadout Update Faster PC Boot Time Bug Fixes' },
  { notes: 'Y11S4', version: 'Operation Vital Signal', date: 'December 1, 2026', highlights: 'Doc Remaster New Weapon: MBZ-19 Thunderbird Buffs ACS12 & TCSG12 Nerfs Ranked Solo/Duo & Flex' },
  { notes: 'Y11S3.3', version: '11.3.3 Patch', date: 'November 3, 2026', highlights: 'Commando 9 & Nitro Cell Buffs Refinement Changes: Ace, Aruni, Brava, Denari, Flores & Jackal Bug Fixes' },
  { notes: 'Y11S3.2', version: '11.3.2 Patch', date: 'October 13, 2026', highlights: 'Noor Buffs Valkyrie Loadout Update: Glaive-12 Tachanka Impact Mode Solid Snake Nerf Fire Damage Increase' },
  { notes: 'Y11S3.1', version: '11.3.1 Patch', date: 'September 22, 2026', highlights: 'Refinement Changes: Buck, Castle, Fenrir, Maestro, Sledge & Thermite M1014 & SPAS-15 Buffs Bug Fixes' },
  { notes: 'Y11S3', version: 'Operation Split Fire', date: 'September 1, 2026', highlights: 'New Operator: Noor Dokkaebi & Kali Updates SMG-12, AR-15.50 & Mk 14 EBR Nerfs Villa Update Legend Division' },
  { notes: 'Y11S2.3', version: '11.2.3 Patch', date: 'August 4, 2026', highlights: 'Hibana, Maverick, Fuze, Tubarão, Oryx & Mute Buffs Impact EMP Grenade Buff Reaper MK2 Recoil Update Bug Fixes' },
  { notes: 'Y11S2.2', version: '11.2.2 Patch', date: 'July 14, 2026', highlights: 'Wamai, Jäger & Zofia Updates Dokkaebi Balancing 416-C Recoil Update Mouse & Keyboard on Console' },
  { notes: 'Y11S2.1', version: '11.2.1 Patch', date: 'June 23, 2026', highlights: 'Dokkaebi & Thorn Balancing Refinement Changes: Sens, IQ, Ash, Finka & Thatcher Bug Fixes' },
  { notes: 'Y11S2', version: 'Operation System Override', date: 'June 2, 2026', highlights: 'Dokkaebi Remaster New Weapon: XK23 New Map: Calypso Casino Ranked 3.0 Gridlock & Zofia Updates' },
];

const read = (name) => JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, name), 'utf8'));
const write = (name, doc) => fs.writeFileSync(path.join(CONTENT_DIR, name), JSON.stringify(doc, null, 2) + '\n');
const norm = (s) => String(s || '').toLowerCase().replace(/\s*x\s*\d+\s*$/, '').replace(/×/g, 'x').replace(/[^a-z0-9]+/g, '');

function applyLoadouts(operators, ubiOps) {
  // Ubisoft mixes casings ("HARD BREACH CHARGE"): keep its items, spelled
  // the way the rest of the site most often spells them.
  const spellings = new Map();
  operators.forEach((op) => (op.weapons || []).forEach((w) => {
    const counts = spellings.get(norm(w.name)) || new Map();
    counts.set(w.name, (counts.get(w.name) || 0) + 1);
    spellings.set(norm(w.name), counts);
  }));
  const spell = (name) => {
    const counts = spellings.get(norm(name));
    return counts ? [...counts].sort((a, b) => b[1] - a[1])[0][0] : name;
  };
  const byId = new Map(ubiOps.map((u) => [u.opId, u]));
  let changed = 0;
  operators.forEach((op) => {
    const ubi = byId.get(op.id);
    if (!ubi || !ubi.primaries.length || !ubi.gadgets.length) {
      console.warn(`apply-ubi-truth: no Ubisoft loadout for ${op.name}, kept the scraped one`);
      return;
    }
    const lists = {
      gadget: ubi.gadgets.map((g) => spell(g.name)),
      primary: ubi.primaries.map((g) => spell(g.name)),
      secondary: ubi.secondaries.map((g) => spell(g.name)),
    };
    const fix = LOADOUT_NOTES[op.id];
    if (fix) {
      const list = lists[fix.slot];
      const has = (name) => name && list.some((n) => norm(n) === norm(name));
      if (has(fix.add) && !has(fix.remove)) console.log(`apply-ubi-truth: Ubisoft's page caught up on ${op.name}, LOADOUT_NOTES entry can go`);
      lists[fix.slot] = [...list.filter((n) => !fix.remove || norm(n) !== norm(fix.remove)), ...(has(fix.add) ? [] : [fix.add])];
    }
    const before = (op.weapons || []).map((w) => `${w.slot}:${norm(w.name)}`).sort().join();
    const images = new Map((op.weapons || []).filter((w) => w.image).map((w) => [norm(w.name), w.image]));
    op.weapons = Object.entries(lists).flatMap(([slot, names]) => names.map((name) => ({
      slot, name, image: slot === 'gadget' ? null : images.get(norm(name)) || null,
    })));
    if (before !== op.weapons.map((w) => `${w.slot}:${norm(w.name)}`).sort().join()) {
      changed += 1;
      console.log(`apply-ubi-truth: loadout ${op.name}`);
    }
  });
  console.log(`apply-ubi-truth: ${changed} loadouts changed`);
}

// Sets item.ubiNotes = [{ version, url, items }] from a changes table.
function applyChanges(list, changes, keyOf) {
  const left = new Set(Object.keys(changes));
  list.forEach((item) => {
    delete item.ubiNotes;
    const entry = changes[keyOf(item)];
    if (!entry) return;
    left.delete(keyOf(item));
    item.ubiNotes = Object.entries(entry).map(([version, items]) => ({ version, url: NOTES[version], items }));
  });
  if (left.size) throw new Error(`apply-ubi-truth: unknown entries ${[...left].join(', ')}`);
}

// Scopes by side, from Ubisoft's designer's notes. Y9S1: the Telescopic is
// "available only on Attacking DMRs". Y10S3: "Automatic weapons on Defense do
// not have access" to the Magnified; slug shotguns and DMRs keep it.
// https://www.ubisoft.com/en-us/game/rainbow-six/siege/news-updates/3jBlCdtRBQx2sCjmY2umNu/y9s1-designers-notes
// https://www.ubisoft.com/en-us/game/rainbow-six/siege/news-updates/4czc3hlHtXrd27crELGDcc/y10s3-designers-notes
const TELESCOPIC = ['Telescopic A', 'Telescopic B'];
const MAGNIFIED = ['Magnified (former 1.5x)', 'Magnified (former ACOG)'];

// Since Y9S1 there are two scope types, Magnified (about 2.5x) and Telescopic
// (about 3.5x). The scraped names predate that. Keyed by attachment id. The
// letters of the Magnified variants are unconfirmed, so those use their old name.
const MAGNIFIED_TEXT = 'Magnifies about 2.5x. Attackers can use it on most primary weapons, defenders only on slug shotguns and marksman rifles.';
const TELESCOPIC_TEXT = "Magnifies about 3.5x. Available only on attackers' marksman rifles.";
const SCOPES = {
  'r6-attach-scope-1-5x': { old: 'Scope 1.5x', name: MAGNIFIED[0], type: 'Magnified scope, about 2.5x', effect: MAGNIFIED_TEXT },
  'r6-attach-scope-2-5x': { old: 'Scope 2.5x', name: MAGNIFIED[1], type: 'Magnified scope, about 2.5x', effect: MAGNIFIED_TEXT },
  'r6-attach-telescopic-a': { old: 'Telescopic A', name: TELESCOPIC[0], type: 'Telescopic scope, about 3.5x', effect: TELESCOPIC_TEXT },
  'r6-attach-scope-3-0x': { old: 'Scope 3.0x', name: TELESCOPIC[1], type: 'Telescopic scope, about 3.5x', effect: TELESCOPIC_TEXT },
  'r6-attach-reflex-sight': { old: 'Reflex Sight', name: 'Reflex Sight', type: 'Non-magnifying sight' },
};

function applyScopeNames() {
  const attachDoc = read('attachments.json');
  const weaponsDoc = read('weapons.json');
  const renamed = new Map();
  for (const [id, { old, ...now }] of Object.entries(SCOPES)) {
    const entry = attachDoc.attachments.find((a) => a.id === id);
    if (!entry) throw new Error(`apply-ubi-truth: no attachment ${id}`);
    Object.assign(entry, now);
    renamed.set(old, now.name);
  }
  weaponsDoc.weapons.forEach((w) => {
    if (w.attachmentsList) w.attachmentsList = w.attachmentsList.map((n) => renamed.get(n) || n);
  });
  write('attachments.json', attachDoc);
  write('weapons.json', weaponsDoc);
}

// Sets gun.without = attachments of a shared weapon this operator cannot use.
function applyAttachmentLimits(operators, weapons) {
  const byName = new Map(weapons.flatMap((w) => [w.name, ...(w.aliases || [])].map((n) => [norm(n), w])));
  const left = new Set(Object.entries(WITHOUT_ATTACHMENTS).flatMap(([id, guns]) => Object.keys(guns).map((n) => `${id} ${n}`)));
  operators.forEach((op) => op.weapons.forEach((gun) => {
    const weapon = gun.slot !== 'gadget' && byName.get(norm(gun.name));
    if (!weapon) return;
    const banned = [...((WITHOUT_ATTACHMENTS[op.id] || {})[weapon.name] || [])];
    if (banned.length) left.delete(`${op.id} ${weapon.name}`);
    if (op.side === 'Defender') {
      banned.push(...TELESCOPIC);
      if (!['DMR', 'SS'].includes((weapon.damageModel || {}).class)) banned.push(...MAGNIFIED);
    }
    const without = banned.filter((n) => (weapon.attachmentsList || []).includes(n));
    if (!without.length) return;
    gun.without = without;
    console.log(`apply-ubi-truth: ${op.name} ${weapon.name} without ${without.join(', ')}`);
  }));
  if (left.size) throw new Error(`apply-ubi-truth: no such loadout weapon: ${[...left].join(', ')}`);
}

function applyProse(id, holders) {
  (PROSE_FIXES[id] || []).forEach(([from, to]) => {
    let found = false;
    holders.forEach(([obj, key]) => {
      const text = String(obj[key] || '');
      if (text.includes(from)) obj[key] = text.replace(from, to);
      found = found || String(obj[key] || '').includes(to);
    });
    if (!found) console.warn(`apply-ubi-truth: prose for ${id} changed upstream, check "${from}"`);
  });
}

// "A Heavy Health Operator" / "2-Health, 2-Speed" in the scraped intro must
// match Ubisoft's ratings.
function fixRatings(text, ubi) {
  const word = { 1: 'Light', 2: 'Medium', 3: 'Heavy' }[ubi.health];
  if (!text || !word || !ubi.speed) return text;
  return text
    .replace(/^(An? )(?:Heavy|Medium|Light)( (?:Health|Armored) (?:Operator|Defender|Attacker))/i, `$1${word}$2`)
    .replace(/\b\d-Health, \d-Speed\b/, `${ubi.health}-Health, ${ubi.speed}-Speed`)
    .replace(/\b\d-Speed, \d-Health\b/, `${ubi.speed}-Speed, ${ubi.health}-Health`);
}

function main() {
  const opsDoc = read('operators.json');
  applyLoadouts(opsDoc.operators, read('ubi-operators.json').operators);
  applyChanges(opsDoc.operators, ABILITY_CHANGES, (op) => op.id);
  applyScopeNames();
  applyAttachmentLimits(opsDoc.operators, read('weapons.json').weapons);
  const loreDoc = read('lore.json');
  const ubiById = new Map(read('ubi-operators.json').operators.map((u) => [u.opId, u]));
  opsDoc.operators.forEach((op) => {
    delete op.gadgetNotes;
    const lore = loreDoc.entries[op.id] || {};
    applyProse(op.id, [[op, 'ability'], [lore, 'howto']]);
    const ubi = ubiById.get(op.id);
    if (!ubi) return;
    op.ability = fixRatings(op.ability, ubi);
    if (lore.howto) lore.howto = fixRatings(lore.howto, ubi);
  });
  write('lore.json', loreDoc);
  write('operators.json', opsDoc);

  const gadgetsDoc = read('gadgets.json');
  applyChanges(gadgetsDoc.gadgets, GADGET_CHANGES, (g) => g.id);
  gadgetsDoc.gadgets.forEach((g) => applyProse(g.id, [[g, 'text']]));
  write('gadgets.json', gadgetsDoc);

  const weaponsDoc = read('weapons.json');
  applyChanges(weaponsDoc.weapons, WEAPON_CHANGES, (w) => w.name);
  for (const [name, entry] of Object.entries(WEAPON_NOTES)) {
    const weapon = weaponsDoc.weapons.find((w) => w.name === name);
    if (!weapon) throw new Error(`unknown weapon ${name}`);
    weapon.damage = entry.damage;
    if (entry.reload) weapon.reload = entry.reload;
    if (weapon.damageModel && weapon.damageModel.mode === 'class') weapon.damageModel.base = entry.damage;
    if (weapon.damageModel && weapon.damageModel.mode === 'ranged') weapon.damageModel.close.dmg = entry.damage;
    const ttk = weapon.ttkComputed;
    if (ttk && ttk.shots && weapon.rof) {
      for (const [armor, hp] of Object.entries({ armor1: 100, armor2: 110, armor3: 125 })) {
        ttk.shots[armor] = Math.ceil(hp / entry.damage);
        ttk[`${armor}Ms`] = Math.round((ttk.shots[armor] - 1) * 60000 / weapon.rof);
      }
    }
  }
  write('weapons.json', weaponsDoc);

  const patchesDoc = read('patches.json');
  const scraped = patchesDoc.patches.filter((p) => p.source !== 'ubisoft');
  const known = new Set(scraped.map((p) => norm(p.version)));
  const added = PATCH_NOTES.filter((p) => !known.has(norm(p.version)))
    .map(({ notes, ...row }) => ({ ...row, latest: false, url: SEASON_PAGES[notes] || NOTES[notes], source: 'ubisoft' }));
  patchesDoc.patches = [...added, ...scraped]
    .map((p, i) => ({ p, i, at: Date.parse(p.date) || 0 }))
    .sort((a, b) => b.at - a.at || a.i - b.i)
    .map(({ p }, i) => ({ ...p, latest: i === 0 }));
  patchesDoc.metadata.sources.ubisoft = 'https://www.ubisoft.com/en-us/game/rainbow-six/siege/news-updates (patch notes)';
  patchesDoc.metadata.count = patchesDoc.patches.length;
  write('patches.json', patchesDoc);
  console.log(`apply-ubi-truth: ${added.length} patch rows from Ubisoft, ${patchesDoc.patches.length} total`);
}

main();
