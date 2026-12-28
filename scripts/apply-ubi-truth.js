#!/usr/bin/env node

// Ubisoft is the source of truth: overlays Ubisoft data on the Fandom and
// Liquipedia content. Runs last, after sync-r6-ubi-loadouts.js and
// merge-ubi-personas.js, before build-data.js. Idempotent, no network.
//   1. Operator loadouts come from Ubisoft's operator pages
//      (content/ubi-operators.json).
//   2. Ubisoft's patch notes win over its operator pages, which can lag
//      behind them (LOADOUT_NOTES, WEAPON_NOTES, GADGET_NOTES).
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
  Y11S3: `${NEWS}6HzsdnbOYovXelORy4mB7z/y11s3-patch-notes-addendum`,
  'Y11S2.3': `${NEWS}2EIn06EmkAIG7su2fpITue/y11s23-patch-notes`,
  'Y11S2.2': `${NEWS}3IoMKS8f3AHlOwBQXfiytt/y11s22-midseason-patch-notes`,
  'Y11S2.1': `${NEWS}7tAny5W9p4yrHmIiH51noI/y11s21-patch-notes`,
  Y11S2: `${NEWS}5wSBB6xoqdH6slG1Pr3mbA/y11s2-patch-notes-addendum`,
};

// Loadout changes in the patch notes that the operator page does not show
// yet. Delete an entry once the page catches up (the run says when).
const LOADOUT_NOTES = {
  'r6-thorn': { slot: 'gadget', remove: 'Barbed Wire', add: 'Observation Blocker', notes: 'Y11S4.1' },
  'r6-valkyrie': { slot: 'secondary', add: 'Glaive-12', notes: 'Y11S3.2' },
};

// Base damage per hit from the patch notes.
const WEAPON_NOTES = {
  M1014: { damage: 30, notes: 'Y11S3.1' },
  'SPAS-15': { damage: 26, notes: 'Y11S3.1' },
};

// Current gadget values the scraped prose does not carry.
const GADGET_NOTES = {
  'r6-thunderbird': {
    notes: 'Y11S4',
    items: ['Starts with 4 Kóna Stations (was 3).', 'Cooldown: 10 seconds (was 15).', 'Cleanses statuses such as stunned and concussed, and protects from them for 1.5 seconds.'],
  },
  'r6-osa': { notes: 'Y11S4.1', items: ['Carries 3 Talon-8 Shields (was 2).'] },
  'r6-flores': {
    notes: 'Y11S4.1',
    items: ['Reaches maximum speed in 2.2 seconds (was 11).', 'Maximum environment destruction range: 4 m (was 3 m).', 'Maximum damage range: 2 m (was 1.5 m).'],
  },
};

// Newest first, same shape and order as the Liquipedia rows.
const PATCH_NOTES = [
  { notes: 'Y11S4.1', version: '11.4.1 Patch', date: 'December 15, 2026', highlights: 'Osa & Flores Buffs Thorn Loadout Update Faster PC Boot Time Bug Fixes' },
  { notes: 'Y11S4', version: 'Operation Vital Signal', date: 'December 1, 2026', highlights: 'Doc Remaster New Weapon: MBZ-19 Thunderbird Buffs ACS12 & TCSG12 Nerfs Ranked Update' },
  { notes: 'Y11S3.3', version: '11.3.3 Patch', date: 'November 3, 2026', highlights: 'Aruni Refinement Mk 14 EBR Damage Update Refinement Changes' },
  { notes: 'Y11S3.2', version: '11.3.2 Patch', date: 'October 13, 2026', highlights: 'Noor Buffs Valkyrie Loadout Update: Glaive-12 Tachanka, Capitão & Osa Buffs Solid Snake Balancing' },
  { notes: 'Y11S3.1', version: '11.3.1 Patch', date: 'September 23, 2026', highlights: 'Refinement Changes: Buck, Castle, Fenrir, Maestro, Sledge & Thermite M1014 & SPAS-15 Buffs Bug Fixes' },
  { notes: 'Y11S3', version: 'Operation Split Fire', date: 'September 1, 2026', highlights: 'New Operator: Noor Dokkaebi Loadout Update' },
  { notes: 'Y11S2.3', version: '11.2.3 Patch', date: 'August 4, 2026', highlights: 'Hibana, Maverick, Fuze, Oryx & Mute Buffs Impact EMP Grenade Buff Reaper MK2 Recoil Update Bug Fixes' },
  { notes: 'Y11S2.2', version: '11.2.2 Patch', date: 'July 14, 2026', highlights: 'Wamai Buffs & Loadout Update Dokkaebi Balancing 416-C Recoil Update Mouse & Keyboard on Console' },
  { notes: 'Y11S2.1', version: '11.2.1 Patch', date: 'June 23, 2026', highlights: 'Dokkaebi & Thorn Balancing Sens, IQ & Finka Refinements Bug Fixes' },
  { notes: 'Y11S2', version: 'Operation System Override', date: 'June 2, 2026', highlights: 'Dokkaebi Remaster New Weapon: XK23 New Map: Calypso Casino Ranked 3.0' },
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

function main() {
  const opsDoc = read('operators.json');
  applyLoadouts(opsDoc.operators, read('ubi-operators.json').operators);
  opsDoc.operators.forEach((op) => {
    const entry = GADGET_NOTES[op.id];
    if (entry) op.gadgetNotes = { version: entry.notes, url: NOTES[entry.notes], items: entry.items };
    else delete op.gadgetNotes;
  });
  write('operators.json', opsDoc);

  const weaponsDoc = read('weapons.json');
  for (const [name, entry] of Object.entries(WEAPON_NOTES)) {
    const weapon = weaponsDoc.weapons.find((w) => w.name === name);
    if (!weapon) throw new Error(`unknown weapon ${name}`);
    weapon.damage = entry.damage;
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
    .map(({ notes, ...row }) => ({ ...row, latest: false, url: NOTES[notes], source: 'ubisoft' }));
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
