// Loot: item table, equip slots, chests and the stat resolver. Pure data + pure functions (no DOM, no storage).
// Every item comes from the crew's Fuchou loot research notes (src = the rank / line it comes from).
// Rules from that doc + BotKing: fixed boss trophies, one chest per level opened on the clear card, 3 rarity tiers shown
// by ink weight (Brush -> Inkstone -> Vermilion Seal), small capped power, cosmetics drawn with shape + ink only.
// Gold is never spent: it only upgrades a level's chest tier. No shop, no purchases, no random rolls.
export const SLOTS = ['head', 'robe', 'sash', 'wraps', 'feet', 'trophy', 'power', 'charm'];
// Boss techniques are not a gear slot: the one in use lives in loot.special (an owned technique id or null).
export const emptyEquipped = () => Object.fromEntries(SLOTS.map(s => [s, null]));
export const TIERS = ['', 'BRUSH', 'INKSTONE', 'VERMILION SEAL']; // tier 1-3

const tiered = (base, name, slot, src, mods = null) => Object.fromEntries([1, 2, 3].map(t => [base + '_' + t,
  { id: base + '_' + t, base, name, slot, tier: t, src, ...(mods ? { mods: mods(t) } : {}) }]));

export const ITEM_DEFS = {
  // Rank 1: "Ink-trail sash - a sash at the waist whose ends trail; higher rarity adds a vermilion tip or longer tail."
  ...tiered('sash', 'Ink-Trail Sash', 'sash', 'Rank 1 cosmetic: ink-trail sash; pacing "L1: first chest gives the ink-trail sash (Brush)"'),
  // Rank 2: "Trailing headband - headband with tails that whip on dashes and kicks."
  ...tiered('headband', 'Trailing Headband', 'head', 'Rank 2 cosmetic: trailing headband; pacing "L2-L4: headband, wraps, first power step"'),
  // Rank 9: "Hand and forearm wraps - wraps that darken or gain a vermilion stripe with rarity."
  ...tiered('wraps', 'Hand Wraps', 'wraps', 'Rank 9 cosmetic: hand and forearm wraps; pacing "L2-L4: headband, wraps, first power step"'),
  // Rank 6: "Punch / kick power - small, capped damage steps"; pacing "first power step (punch +1)". Power = damage multiplier.
  ...tiered('power', 'Striking Power', 'power', 'Rank 6 power: small capped damage steps; pacing "first power step (punch +1)"',
    t => ({ power: [0, 0.1, 0.15, 0.2][t] })),
  // Rank 3: "Boss trophies - beat a boss, keep its signature token (Iron Wok Zhu's wok lid as a back shield,
  // Lady Jade Pipa's pipa pick as a pendant, etc.)". Fixed boss drops; technique = boss move data slot (built later).
  // Rank 10: "Speed (light feet) - small walk/dash speed step, capped" (the cap keeps the hero under goon reach rules).
  ...tiered('feet', 'Light Feet', 'feet', 'Rank 10 power: light feet, a small capped walk speed step; pacing "L5-L8"',
    t => ({ speed: [0, 0.05, 0.1, 0.15][t] })),
  // Loot v2 (Digger spec, Dec 17) D2: robes are cosmetic only. Brush = a longer hem, Inkstone = an ink hem band,
  // Vermilion Seal = a vermilion hem line. Chests L9-L11 (held until those levels exist).
  ...tiered('robe', 'Ink Robe', 'robe', 'Loot v2 spec B/D2: cosmetic robe, hem and trim by tier; chests L9-L11'),
  trophy_wok_lid: { id: 'trophy_wok_lid', name: "Zhu's Wok Lid", slot: 'trophy', tier: 0, boss: 1, technique: null,
    src: "Rank 3 boss trophy: Iron Wok Zhu's wok lid as a back shield" },
  trophy_jade_key: { id: 'trophy_jade_key', name: "Twins' Jade Key", slot: 'trophy', tier: 0, boss: 2, technique: null,
    src: 'Rank 3 boss trophy ("etc."): the key on a jade cord the Twins drop in the Level 2 story' },
  trophy_pipa_pick: { id: 'trophy_pipa_pick', name: 'Pipa Pick Pendant', slot: 'trophy', tier: 0, boss: 3, technique: null,
    src: "Rank 3 boss trophy: Lady Jade Pipa's pipa pick as a pendant" },
  trophy_blossom_blade: { id: 'trophy_blossom_blade', name: 'Sheathed Blossom Blade', slot: 'trophy', tier: 0, boss: 5, technique: null,
    src: 'Rank 3 boss trophy + Rank 5 "weapon on the back - a sheathed straight sword", purely cosmetic' },
  trophy_shadow_lantern: { id: 'trophy_shadow_lantern', name: "Fang's Shadow Lantern", slot: 'trophy', tier: 0, boss: 6, technique: null,
    src: 'Rank 3 boss trophy ("etc."): the paper lantern Shadow Lantern Fang fights with, hung at the hip' },
  trophy_crane_feather: { id: 'trophy_crane_feather', name: 'Crane Feather Pin', slot: 'trophy', tier: 0, boss: 7, technique: null,
    src: "Rank 3 boss trophy (\"etc.\"): Crane-Leg Wei's white crest feather, pinned in the topknot" },
  trophy_master_brush: { id: 'trophy_master_brush', name: "Mo's Master Brush", slot: 'trophy', tier: 0, boss: 8, technique: null,
    src: "Rank 3 boss trophy + Rank 5 \"weapon on the back\": Brushmaster Mo's long brush strapped across the back" },
  trophy_bronze_bell: { id: 'trophy_bronze_bell', name: 'Bronze Bell Charm', slot: 'trophy', tier: 0, boss: 9, technique: null,
    src: "Rank 3 boss trophy (\"etc.\"): a bronze bell from the Iron Bell General's foundry, worn as a pendant" },

  // L9-L12 boss trophies (spec B). Shape and ink only on the hero; never text, glyphs or seals on the sprite.
  trophy_gale_ribbon: { id: 'trophy_gale_ribbon', name: 'Gale Charm', slot: 'trophy', tier: 0, boss: 10, technique: null,
    src: 'Loot v2 spec B: twin ribbon tails at the waist, from the Gale-Fist Twins (L9)' },
  trophy_red_bracer: { id: 'trophy_red_bracer', name: 'Bronze-Lock Bracer', slot: 'trophy', tier: 0, boss: 11, technique: null,
    src: 'Loot v2 spec B: forearm band with a vermilion edge, from Warden Bronze-Lock (L10)' },
  trophy_scar_pauldron: { id: 'trophy_scar_pauldron', name: 'Scarred Pauldron', slot: 'trophy', tier: 0, boss: 12, technique: null,
    src: 'Loot v2 spec B: shoulder plate, from General Thousand-Scars (L11)' },
  trophy_vermilion_seal: { id: 'trophy_vermilion_seal', name: 'Vermilion Seal (reclaimed)', slot: 'trophy', tier: 0, boss: 13, technique: null,
    src: 'Loot v2 spec B: small seal case at the belt, shape only, from Lord Black Ink (L12)' },

  // Loot v2 boss techniques (spec B): one in use at a time (loot.special). They only change existing moves (D3: no new
  // input). fx = what the sim reads (see resolveFx). Numbers are bossbot-tuned starting values (test/loot2.test.js).
  ...tech('wok_spin', 'Wok Spin', 1, 'Sweep +1 damage, +2 frames recovery', { moves: { sweep: { dmg: 1, recover: 2 } } }),
  ...tech('twin_jab', 'Twin Jab', 2, 'Punch 1 frame faster, 6 px shorter', { moves: { punch: { startup: -1, reach: -6 } } }), // high-risk pick: learned bossbot dies ~2x at L6-L8 (from the startup, not the reach)
  ...tech('pipa_step', 'Pipa Step', 3, 'CLUTCH window +2 frames; kick recovers 1 frame slower', { clutchEarly: 2, moves: { kick: { recover: 1 } } }), // tuned: kick -1 dmg was a trap (103-112% fight time); +2 recover doubled deaths
  ...tech('blade_recall', 'Blade Recall', 5, 'Drop kick knocks back harder; +2 frames landing', { moves: { drop: { kb: 3 } }, landExtra: 2 }),
  ...tech('lantern_feint', 'Lantern Feint', 6, 'First hit after a whiff +1 damage', { whiffBonus: 1 }),
  ...tech('crane_sweep', 'Crane Sweep', 7, 'Sweep reaches 12 px further, 1 frame slower', { moves: { sweep: { reach: 12, startup: 1 } } }),
  ...tech('ink_brush', 'Ink Brush', 8, 'Every 5th hit of a combo +1 damage', { comboBonus: 1 }),
  ...tech('bell_guard', 'Bell Guard', 9, 'First hit taken each wave -1 (min 1); walk 3% slower', { guard: 1, speedPct: -0.03 }),
  ...tech('gale_kick', 'Gale Kick', 10, 'Flying kick +1 damage, 10% slower flight', { moves: { airkick: { dmg: 1, flyVx: -0.64 } } }),
  ...tech('red_counter', 'Red Counter', 11, 'CLUTCH +1 damage; the first frame of each flash no longer counts', { clutchDmg: 1, clutchEarly: -1 }),
  ...tech('scar_rush', 'Scar Rush', 12, 'Walk 4% faster (inside the speed cap)', { speedPct: 0.04 }),
  ...tech('black_ink_palm', 'Black Ink Palm', 13, '+1 damage on every hit while HP is 2 or less', { lowHpBonus: 1 }),
  // Charms (spec B, new slot): permanent trade-off trinkets. Granted on the L10 / L11 clears (D5), never auto-worn.
  charm_jade: { id: 'charm_jade', name: 'Jade Charm', slot: 'charm', tier: 2, desc: 'CLUTCH window +2 frames; damage x0.95',
    fx: { clutchEarly: 2, powerMult: 0.95 }, src: 'Loot v2 spec B: Jade Charm, L10 clear (D5)' },
  charm_iron: { id: 'charm_iron', name: 'Iron Charm', slot: 'charm', tier: 2, desc: 'Kick +1 damage; walk 4% slower',
    fx: { moves: { kick: { dmg: 1 } }, speedPct: -0.04 }, src: 'Loot v2 spec B: Iron Charm, L11 clear (D5)' },
};
function tech(key, name, boss, desc, fx) {
  const id = 'tech_' + key; return { [id]: { id, name, slot: 'special', tier: 0, boss, desc, fx, src: 'Loot v2 spec B: boss technique' } };
}

// Per level (stage id): the chest item line (tier picked by gold) and the boss trophy.
export const LEVEL_LOOT = {
  1: { chest: 'sash', trophy: 'trophy_wok_lid', tech: 'tech_wok_spin' },
  2: { chest: 'headband', trophy: 'trophy_jade_key', tech: 'tech_twin_jab' },
  3: { chest: 'wraps', trophy: 'trophy_pipa_pick', tech: 'tech_pipa_step' },
  5: { chest: 'power', trophy: 'trophy_blossom_blade', tech: 'tech_blade_recall' },
  // L5-L8 (pacing "first Inkstone items"): new light feet, then the early lines again starting at Inkstone (minTier 2).
  6: { chest: 'feet', trophy: 'trophy_shadow_lantern', tech: 'tech_lantern_feint' },
  7: { chest: 'sash', trophy: 'trophy_crane_feather', minTier: 2, tech: 'tech_crane_sweep' },
  8: { chest: 'headband', trophy: 'trophy_master_brush', minTier: 2, tech: 'tech_ink_brush' },
  9: { chest: 'wraps', trophy: 'trophy_bronze_bell', minTier: 2, tech: 'tech_bell_guard' },
  // L9-L12 (spec C6/C7): robe chests (L10 at least Inkstone, L11 Vermilion Seal), Jade / Iron charms granted on the
  // L10 / L11 clears whatever the chest tier (D5). L12: Striking Power tier 3 if not owned, else the tier-3 robe.
  10: { chest: 'robe', trophy: 'trophy_gale_ribbon', tech: 'tech_gale_kick' },
  11: { chest: 'robe', trophy: 'trophy_red_bracer', minTier: 2, tech: 'tech_red_counter', charm: 'charm_jade' },
  12: { chest: 'robe', trophy: 'trophy_scar_pauldron', minTier: 3, tech: 'tech_scar_rush', charm: 'charm_iron' },
  13: { chest: 'power', trophy: 'trophy_vermilion_seal', minTier: 3, chestElse: 'robe', tech: 'tech_black_ink_palm' },
};
// Chest tier from the gold you actually picked up on that floor (share of all gold that dropped there).
export const CHEST_TIER_AT = [0, 0, 0.8, 0.95]; // tier 2 Inkstone >= 80% (was 75%: a mashing player got it on 8 of 12 levels), tier 3 Vermilion Seal >= 95%
export function chestTier(gold, dropped) {
  const r = dropped > 0 ? gold / dropped : 1;
  return r >= CHEST_TIER_AT[3] ? 3 : r >= CHEST_TIER_AT[2] ? 2 : 1;
}

// Floor clear: open that level's chest (only a better tier than before gives a new item, never duplicates) and keep
// the boss trophy. Mutates loot; returns what was new. New gear goes on if its slot is empty or holds a lower tier.
export function awardClear(loot, levelId, gold, dropped) {
  const L = LEVEL_LOOT[levelId]; if (!L) return { tier: 0, item: null, trophy: null, prevTier: 0 };
  const tier = Math.max(L.minTier || 1, chestTier(gold, dropped)), prevTier = loot.chests[levelId] || 0;
  const give = (id) => {
    if (!ITEM_DEFS[id] || loot.inv.includes(id)) return null;
    loot.inv.push(id);
    const it = ITEM_DEFS[id], cur = ITEM_DEFS[loot.equipped[it.slot]];
    if (!cur || (cur.base && cur.base === it.base && cur.tier < it.tier)) loot.equipped[it.slot] = id;
    return id;
  };
  let item = null;
  if (tier > prevTier) {
    loot.chests[levelId] = tier;
    const line = L.chestElse && loot.inv.includes(L.chest + '_' + tier) ? L.chestElse : L.chest; // L12: power 3, else robe 3
    item = give(line + '_' + tier);
  }
  // Loot v2 (spec C1, C5): the clear also teaches the boss technique; the first one goes into an empty loot.special,
  // later ones never replace the player's pick.
  const trophy = give(L.trophy);
  let technique = null;
  if (L.tech && ITEM_DEFS[L.tech] && !loot.inv.includes(L.tech)) {
    loot.inv.push(L.tech); technique = L.tech;
    if (!loot.special && !loot.inv.some(id => id !== L.tech && ITEM_DEFS[id]?.slot === 'special')) loot.special = L.tech; // first one only
  }
  // Charms (D5): granted on the clear whatever the chest tier; a trade-off is the player's pick, so never auto-worn.
  let charm = null;
  if (L.charm && ITEM_DEFS[L.charm] && !loot.inv.includes(L.charm)) { loot.inv.push(L.charm); charm = L.charm; }
  return { tier, prevTier, item, trophy, technique, charm };
}

export function toggleEquip(loot, id) {
  const it = ITEM_DEFS[id]; if (!it || !loot.inv.includes(id)) return;
  if (it.slot === 'special') { loot.special = loot.special === id ? null : id; return; }
  loot.equipped[it.slot] = loot.equipped[it.slot] === id ? null : id;
}

// What the renderer draws on the hero: tiers per cosmetic slot (0 = none) and the trophy shape.
export function gearVisual(equipped = {}) {
  const t = (s) => ITEM_DEFS[equipped[s]]?.tier || 0;
  const tr = ITEM_DEFS[equipped.trophy];
  return { sash: t('sash'), head: t('head'), wraps: t('wraps'), robe: t('robe'), trophy: tr ? tr.id.replace('trophy_', '') : null };
}

// Hard caps on what gear can add: power is a damage multiplier (1 = base), speed is the hero's walk speed.
// The hero must always out-walk the goon approach cap (4.1); loot never makes him more than a small step faster.
export const BASE_STATS = { power: 1, speed: 4.3 };
export const LOOT_CAP = { power: 0.3, speed: 0.2 };
export function applyLootModifiers(base, equipped = {}, defs = ITEM_DEFS, special = null) {
  let power = 0, speed = 0;
  for (const slot of SLOTS) {
    const it = defs[equipped?.[slot]];
    if (!it || it.slot !== slot || !it.mods) continue;
    power += Number(it.mods.power) || 0; speed += Number(it.mods.speed) || 0;
  }
  const clamp = (v, cap) => Math.max(0, Math.min(cap, v));
  const fx = resolveFx([defs[special]?.slot === 'special' ? defs[special] : null, defs[equipped?.charm]?.slot === 'charm' ? defs[equipped.charm] : null]);
  const pw = (base.power + clamp(power, LOOT_CAP.power)) * fx.powerMult;
  const sp = Math.max(SPEED_FLOOR, Math.min(base.speed + LOOT_CAP.speed, (base.speed + clamp(speed, LOOT_CAP.speed)) * (1 + fx.speedPct)));
  return { ...base, power: +pw.toFixed(4), speed: +sp.toFixed(4), fx };
}
// The hero never walks slower than this (goon approach cap 4.1 + a margin), whatever trade-offs are stacked.
export const SPEED_FLOOR = 4.15;
// Technique + charm effects merged into one plain object for the sim. Move deltas add; the CLUTCH grace is capped at 3
// frames; flat damage bonuses each apply to one move or one condition only (spec C9), never to every hit.
export function resolveFx(items) {
  const fx = { moves: {}, clutchEarly: 0, landExtra: 0, whiffBonus: 0, comboBonus: 0, guard: 0, clutchDmg: 0, lowHpBonus: 0, powerMult: 1, speedPct: 0 };
  for (const it of items) {
    const f = it?.fx; if (!f) continue;
    for (const [mv, d] of Object.entries(f.moves || {})) for (const [k, v] of Object.entries(d)) (fx.moves[mv] ||= {})[k] = (fx.moves[mv][k] || 0) + v;
    for (const k of ['clutchEarly', 'landExtra', 'whiffBonus', 'comboBonus', 'guard', 'clutchDmg', 'lowHpBonus', 'speedPct']) fx[k] += f[k] || 0;
    if (f.powerMult) fx.powerMult *= f.powerMult;
  }
  fx.clutchEarly = Math.max(-1, Math.min(3, fx.clutchEarly)); // Red Counter can shave 1 frame; graces cap at 3
  return fx;
}
