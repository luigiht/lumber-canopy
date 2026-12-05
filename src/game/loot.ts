import type { ItemId } from './items';
import { BIRD_ONLY, MARKET_ONLY, SPECIES_IDS } from './plants';

/** Species the river and the otter can turn up (the birds and the market keep a few to themselves). */
const WILD = SPECIES_IDS.filter((s) => !BIRD_ONLY.includes(s) && !MARKET_ONLY.includes(s));
import { TOOL_STATS, levelIndex } from './tools';
import type { WildlifeId } from '@/config/wildlife';

/**
 * What the river brings down to the bridge. Only non-living debris: wood, scrap and the odd bottle
 * with a cutting or seeds inside. No fish are ever caught.
 */
const COMMON: [ItemId, number][] = [
  ['driftwood', 5],
  ['scrapWood', 4],
];
const UNCOMMON: [ItemId, number][] = [
  ['metal', 2],
  ['nails', 2],
  ['glass', 2],
  ['rope', 2],
];
const RARE: [ItemId, number][] = [
  ['copper', 3],
  ...WILD.map((s): [ItemId, number] => [`cutting:${s}`, 1]),
  ...WILD.map((s): [ItemId, number] => [`seed:${s}`, 1]),
];

const UNCOMMON_CHANCE = 0.24;

function weighted(table: [ItemId, number][], r: number): ItemId {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let t = r * total;
  for (const [id, w] of table) {
    t -= w;
    if (t <= 0) return id;
  }
  return table[table.length - 1][0];
}

export interface Catch {
  item: ItemId;
  amount: number;
  rarity: 'common' | 'uncommon' | 'rare';
}

/** One find from the river: `rare` is the chance of a rare item, `extra` adds to the amount. */
export function rollLoot(
  { rare, extra, rareTable = RARE }: { rare: number; extra: number; rareTable?: [ItemId, number][] },
  rnd: () => number = Math.random,
): Catch {
  const r = rnd();
  if (r < rare) return { item: weighted(rareTable, rnd()), amount: 1, rarity: 'rare' };
  if (r < rare + UNCOMMON_CHANCE) return { item: weighted(UNCOMMON, rnd()), amount: 1 + extra, rarity: 'uncommon' };
  return { item: weighted(COMMON, rnd()), amount: 1 + Math.floor(rnd() * 2) + extra, rarity: 'common' };
}

export function rollCatch(rodLevel: number, rnd: () => number = Math.random): Catch {
  const li = levelIndex(rodLevel);
  return rollLoot({ rare: TOOL_STATS.rod.rare[li], extra: TOOL_STATS.rod.extra[li] }, rnd);
}

/** The otter knows where seeds wash up: its rare finds favour seeds, so feeding it can pay for itself. */
const OTTER_RARE: [ItemId, number][] = [
  ['copper', 3],
  ...WILD.map((s): [ItemId, number] => [`seed:${s}`, 3]),
  ...WILD.map((s): [ItemId, number] => [`cutting:${s}`, 1]),
];

/** Seeds the wind leaves in the broadleaf trees: mostly the common, easy-growing kinds. */
const TREE_SEEDS: [ItemId, number][] = [
  ['seed:spider', 4],
  ['seed:pothos', 4],
  ['seed:fern', 2],
  ['seed:snake', 1],
  ['seed:monstera', 0.5],
  ['seed:lavender', 2],
  ['seed:begonia', 1.5],
  ['seed:lily', 1],
  ['seed:calathea', 0.6],
  ['seed:cactus', 0.6],
  ['seed:paradise', 0.3],
  ['seed:peperomia', 3],
  ['seed:aloe', 2],
  ['seed:hoya', 1],
  ['seed:pearls', 0.6],
  ['seed:fiddle', 0.4],
];

/** Seeds picked from a tree: 1, sometimes 2. */
export function rollTreeSeed(rnd: () => number = Math.random): { item: ItemId; amount: number } {
  return { item: weighted(TREE_SEEDS, rnd()), amount: rnd() < 0.35 ? 2 : 1 };
}

/** What a fed bird brings back: bits for building, seeds of the less common kinds, and now and then a seed only birds know. */
const BIRD_COMMON: [ItemId, number][] = [
  ['rope', 3],
  ['nails', 2],
  ['glass', 2],
  ['seed:peperomia', 1],
  ['seed:aloe', 1],
];
const BIRD_RARE: [ItemId, number][] = [
  ['seed:orchid', 4],
  ['seed:paradise', 2],
  ['seed:fiddle', 2],
  ['seed:pearls', 2],
  ['seed:hoya', 2],
  ['seed:monstera', 1],
  ['copper', 2],
];

/** Every item a bird can bring (one journal page each). */
export const BIRD_GIFT_ITEMS: ItemId[] = [...new Set([...BIRD_COMMON, ...BIRD_RARE].map(([id]) => id))];

/** Every material the otter can bring; its plant finds are grouped as seeds and cuttings in the journal. */
export const OTTER_FIND_MATERIALS: ItemId[] = [...new Set([...COMMON, ...UNCOMMON, ...OTTER_RARE].map(([id]) => id))].filter(
  (id) => !id.includes(':'),
);

/** A bird's gift. `rareBoost` (0..1) raises the chance of a rare one: birds repay rarer seeds. */
export function rollBirdGift(rareBoost = 0, rnd: () => number = Math.random): Catch {
  if (rnd() < 0.3 + rareBoost * 0.3) return { item: weighted(BIRD_RARE, rnd()), amount: 1, rarity: 'rare' };
  const item = weighted(BIRD_COMMON, rnd());
  return { item, amount: item.startsWith('seed:') ? 2 : 1 + Math.floor(rnd() * 2), rarity: 'uncommon' };
}

export function rollOtterFind(level: { rare: number; extra: number }, rnd: () => number = Math.random): Catch {
  return rollLoot({ rare: level.rare, extra: level.extra, rareTable: OTTER_RARE }, rnd);
}

/**
 * What a fed visitor leaves: existing materials, each with a reason to be where that animal is (no
 * animal is ever harmed for them). Seeds and cuttings are of the kinds that grow wild in the valley.
 */
const WILDLIFE_GIFTS: Record<WildlifeId, { common: [ItemId, number][]; rare: [ItemId, number][] }> = {
  ducks: { common: [['driftwood', 3], ['rope', 2]], rare: WILD.map((s): [ItemId, number] => [`seed:${s}`, 1]) },
  heron: { common: [['glass', 3], ['metal', 2]], rare: [['copper', 1]] },
  fox: { common: [['nails', 3], ['metal', 2]], rare: WILD.map((s): [ItemId, number] => [`seed:${s}`, 1]) },
  deer: { common: [['scrapWood', 1]], rare: WILD.map((s): [ItemId, number] => [`cutting:${s}`, 1]) },
};

/** A fed visitor's gift. `rareBoost` (0..1) raises the chance of a rare one, as for the birds. */
export function rollWildlifeGift(id: WildlifeId, rareBoost = 0, rnd: () => number = Math.random): Catch {
  const table = WILDLIFE_GIFTS[id];
  if (rnd() < 0.12 + rareBoost * 0.25) return { item: weighted(table.rare, rnd()), amount: 1, rarity: 'rare' };
  return { item: weighted(table.common, rnd()), amount: 1 + Math.floor(rnd() * 2), rarity: 'common' };
}
