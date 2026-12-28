// 10 ultra-rare secret cosmetic drops: definitions, non-clashing slots, Pass 1 migration, union-merge, and drop table.
export const WARDROBE_ITEMS = [
  { id: 'bamboo_hat',     name: 'Bamboo Hat',           slot: 'head',     exclusive: true  },
  { id: 'santa_hat',      name: 'Santa Hat',            slot: 'head',     exclusive: true  },
  { id: 'golden_crest',   name: 'Golden Rooster Crest', slot: 'head',     exclusive: true  },
  { id: 'golden_gi',      name: 'Golden Gi',            slot: 'outfit',   exclusive: true  },
  { id: 'shadow_ink_gi',  name: 'Shadow Ink Gi',        slot: 'outfit',   exclusive: true  },
  { id: 'crimson_speedo', name: 'Crimson Speedo',       slot: 'outfit',   exclusive: true  },
  { id: 'furry_tail',     name: 'Furry Tail',           slot: 'tail',     exclusive: false },
  { id: 'long_ponytail',  name: 'Super-Long Ponytail',  slot: 'ponytail', exclusive: false },
  { id: 'jade_sash',      name: 'Jade Dragon Sash',     slot: 'sash',     exclusive: false },
  { id: 'opera_mask',     name: 'Opera Mask',           slot: 'mask',     exclusive: false },
];

export const WARDROBE_BY_ID = Object.fromEntries(WARDROBE_ITEMS.map(x => [x.id, x]));
export const WARDROBE_IDS = WARDROBE_ITEMS.map(x => x.id);
const HEAD_IDS = new Set(['bamboo_hat', 'santa_hat', 'golden_crest']);
const OUTFIT_IDS = new Set(['golden_gi', 'shadow_ink_gi', 'crimson_speedo']);

export function emptyWardrobeEquipped() {
  return { head: null, outfit: null, tail: false, ponytail: false, sash: false, mask: false };
}

export function cleanFound(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  for (const x of raw) if (typeof x === 'string' && WARDROBE_BY_ID[x]) seen.add(x);
  return WARDROBE_IDS.filter(id => seen.has(id));
}

export function cleanEquipped(raw, allowedFound = null) {
  const e = raw && typeof raw === 'object' ? raw : {};
  const allow = allowedFound ? new Set(allowedFound) : null;
  const ok = (id) => !!id && !!WARDROBE_BY_ID[id] && (!allow || allow.has(id));
  const head = HEAD_IDS.has(e.head) && ok(e.head) ? e.head : null;
  const outfit = OUTFIT_IDS.has(e.outfit) && ok(e.outfit) ? e.outfit : null;
  return {
    head,
    outfit,
    tail: Boolean(e.tail) && ok('furry_tail'),
    ponytail: Boolean(e.ponytail) && ok('long_ponytail'),
    sash: Boolean(e.sash) && ok('jade_sash'),
    mask: Boolean(e.mask) && ok('opera_mask'),
  };
}

// Migrate Pass 1 { hat: 'none'|'bamboo'|'santa', tail: boolean } into { found, equipped } without losing anything.
export function migrateWardrobe(rawWardrobe, legacyCosmetics, allowAll = false) {
  const foundSet = new Set(cleanFound(rawWardrobe?.found));
  const eq = cleanEquipped(rawWardrobe?.equipped);
  if (legacyCosmetics && typeof legacyCosmetics === 'object') {
    if (legacyCosmetics.hat === 'bamboo') { foundSet.add('bamboo_hat'); if (!eq.head) eq.head = 'bamboo_hat'; }
    else if (legacyCosmetics.hat === 'santa') { foundSet.add('santa_hat'); if (!eq.head) eq.head = 'santa_hat'; }
    if (legacyCosmetics.tail) { foundSet.add('furry_tail'); eq.tail = true; }
  }
  const found = WARDROBE_IDS.filter(id => foundSet.has(id));
  return { found, equipped: allowAll ? cleanEquipped(eq) : cleanEquipped(eq, found) };
}

export function mergeFound(a, b) {
  const set = new Set([...cleanFound(a), ...cleanFound(b)]);
  return WARDROBE_IDS.filter(id => set.has(id));
}

export function isEquipped(equipped, id) {
  const item = WARDROBE_BY_ID[id];
  if (!item || !equipped) return false;
  if (item.slot === 'head') return equipped.head === id;
  if (item.slot === 'outfit') return equipped.outfit === id;
  return Boolean(equipped[item.slot]);
}

export function toggleEquipped(equipped, id) {
  const item = WARDROBE_BY_ID[id];
  const cur = cleanEquipped(equipped);
  if (!item) return cur;
  if (item.slot === 'head') return { ...cur, head: cur.head === id ? null : id };
  if (item.slot === 'outfit') return { ...cur, outfit: cur.outfit === id ? null : id };
  return { ...cur, [item.slot]: !cur[item.slot] };
}

// Drop table for ultra-rare secret cosmetics across 5 distinct gameplay sources.
export const DROP_TABLE = {
  prop:    { chance: 0.04, pool: ['bamboo_hat', 'furry_tail', 'crimson_speedo'] },
  boss:    { chance: 0.12, pool: ['golden_gi', 'shadow_ink_gi', 'golden_crest', 'opera_mask'] },
  clutch3: { chance: 0.15, pool: ['long_ponytail', 'jade_sash', 'shadow_ink_gi'] },
  bonus:   { chance: 0.14, pool: ['santa_hat', 'golden_crest', 'crimson_speedo', 'bamboo_hat'] },
  shrine:  { chance: 0.18, pool: ['jade_sash', 'opera_mask', 'long_ponytail', 'golden_gi'] },
};

export function rollWardrobeDrop(source, found = [], rng = Math.random) {
  const entry = DROP_TABLE[source];
  if (!entry) return null;
  const have = new Set(cleanFound(found));
  if (have.size >= WARDROBE_IDS.length) return null;
  if (rng() >= entry.chance) return null;
  let candidates = entry.pool.filter(id => !have.has(id));
  if (!candidates.length) candidates = WARDROBE_IDS.filter(id => !have.has(id));
  if (!candidates.length) return null;
  const id = candidates[Math.floor(rng() * candidates.length) % candidates.length];
  return WARDROBE_BY_ID[id] || null;
}
