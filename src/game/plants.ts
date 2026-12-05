/** Houseplants the player can propagate. Growth is measured in in-game hours. */

export type SpeciesId =
  | 'pothos'
  | 'spider'
  | 'fern'
  | 'snake'
  | 'monstera'
  | 'lily'
  | 'paradise'
  | 'calathea'
  | 'cactus'
  | 'lavender'
  | 'begonia'
  | 'peperomia'
  | 'aloe'
  | 'hoya'
  | 'fiddle'
  | 'pearls'
  | 'orchid'
  | 'jade'
  | 'anthurium'
  | 'calamondin';

export interface Species {
  id: SpeciesId;
  name: string;
  /** In-game hours from a fresh cutting to a mature plant. Seeds take longer (see SEED_FACTOR). */
  hours: number;
  /** Coins when sold at the delivery box. */
  price: number;
  /** Materials offered instead of coins at the delivery box. */
  trade: Partial<Record<string, number>>;
  /** Cuttings you get each time you propagate a mature plant. */
  cuttings: number;
  /** Seeds you get when harvesting a bed of it in the garden field. */
  fieldSeeds: number;
  blurb: string;
}

export const SPECIES: Record<SpeciesId, Species> = {
  pothos: {
    id: 'pothos',
    name: 'Pothos',
    hours: 6,
    price: 8,
    trade: { metal: 2 },
    cuttings: 2,
    fieldSeeds: 3,
    blurb: 'Trailing vines that root happily in a jar of water.',
  },
  spider: {
    id: 'spider',
    name: 'Spider plant',
    hours: 5,
    price: 6,
    trade: { rope: 2 },
    cuttings: 3,
    fieldSeeds: 3,
    blurb: 'Sends out baby plantlets you can pot straight away.',
  },
  fern: {
    id: 'fern',
    name: 'Boston fern',
    hours: 8,
    price: 10,
    trade: { glass: 2, nails: 2 },
    cuttings: 2,
    fieldSeeds: 3,
    blurb: 'Loves the misty air by the river.',
  },
  snake: {
    id: 'snake',
    name: 'Snake plant',
    hours: 10,
    price: 14,
    trade: { metal: 3, copper: 1 },
    cuttings: 2,
    fieldSeeds: 2,
    blurb: 'Tough and upright; grows from a single leaf cutting.',
  },
  monstera: {
    id: 'monstera',
    name: 'Monstera',
    hours: 14,
    price: 22,
    trade: { copper: 2 },
    cuttings: 2,
    fieldSeeds: 2,
    blurb: 'Big split leaves. The pride of any cabin.',
  },
  lily: {
    id: 'lily',
    name: 'Peace lily',
    hours: 9,
    price: 12,
    trade: { glass: 2, rope: 1 },
    cuttings: 2,
    fieldSeeds: 3,
    blurb: 'Glossy leaves and white blooms; it droops to tell you it’s thirsty.',
  },
  paradise: {
    id: 'paradise',
    name: 'Bird of paradise',
    hours: 16,
    price: 26,
    trade: { copper: 2, glass: 1 },
    cuttings: 1,
    fieldSeeds: 2,
    blurb: 'Tall paddle leaves and an orange flower like a crane in flight.',
  },
  calathea: {
    id: 'calathea',
    name: 'Painted calathea',
    hours: 11,
    price: 16,
    trade: { metal: 2, nails: 2 },
    cuttings: 2,
    fieldSeeds: 2,
    blurb: 'Striped leaves with a pink midrib that fold up at night, like hands in prayer.',
  },
  cactus: {
    id: 'cactus',
    name: 'Desert cactus',
    hours: 12,
    price: 12,
    trade: { nails: 3 },
    cuttings: 2,
    fieldSeeds: 3,
    blurb: 'Barely needs water, and blooms pink when it feels like it.',
  },
  lavender: {
    id: 'lavender',
    name: 'Lavender',
    hours: 7,
    price: 9,
    trade: { rope: 1, glass: 1 },
    cuttings: 3,
    fieldSeeds: 4,
    blurb: 'Purple spikes that make the whole cabin smell of summer.',
  },
  begonia: {
    id: 'begonia',
    name: 'Ruby begonia',
    hours: 8,
    price: 11,
    trade: { metal: 1, rope: 2 },
    cuttings: 3,
    fieldSeeds: 3,
    blurb: 'Wing-shaped leaves and clusters of little red flowers.',
  },
  peperomia: {
    id: 'peperomia',
    name: 'Peperomia',
    hours: 6,
    price: 9,
    trade: { glass: 1, nails: 1 },
    cuttings: 3,
    fieldSeeds: 3,
    blurb: 'A tidy rosette of round, glossy leaves that fits on any shelf.',
  },
  aloe: {
    id: 'aloe',
    name: 'Aloe vera',
    hours: 9,
    price: 11,
    trade: { metal: 1, glass: 1 },
    cuttings: 2,
    fieldSeeds: 3,
    blurb: 'Plump, spiky blue-green fans with soothing gel inside.',
  },
  hoya: {
    id: 'hoya',
    name: 'Wax plant',
    hours: 10,
    price: 15,
    trade: { rope: 2, glass: 1 },
    cuttings: 2,
    fieldSeeds: 2,
    blurb: 'Waxy leaves on trailing vines, and balls of pink star flowers.',
  },
  fiddle: {
    id: 'fiddle',
    name: 'Fiddle-leaf fig',
    hours: 15,
    price: 24,
    trade: { copper: 2, nails: 1 },
    cuttings: 1,
    fieldSeeds: 2,
    blurb: 'A little tree with big violin-shaped leaves.',
  },
  pearls: {
    id: 'pearls',
    name: 'String of pearls',
    hours: 12,
    price: 18,
    trade: { glass: 2, copper: 1 },
    cuttings: 3,
    fieldSeeds: 2,
    blurb: 'Strands of tiny green beads that spill over the rim of the pot.',
  },
  orchid: {
    id: 'orchid',
    name: 'Moth orchid',
    hours: 18,
    price: 32,
    trade: { copper: 3 },
    cuttings: 1,
    fieldSeeds: 1,
    blurb: 'Arching sprays of two-tone flowers. Find its seeds from visiting birds or at the farmers market.',
  },
  // Sold only at the farmers market by the lake (see MARKET_ONLY).
  jade: {
    id: 'jade',
    name: 'Jade plant',
    hours: 11,
    price: 16,
    trade: { metal: 1, stone: 4 },
    cuttings: 3,
    fieldSeeds: 2,
    blurb: 'A little succulent tree with thick, glossy leaves on stout branches. The market says it brings luck.',
  },
  anthurium: {
    id: 'anthurium',
    name: 'Anthurium',
    hours: 12,
    price: 20,
    trade: { glass: 2, rope: 1 },
    cuttings: 2,
    fieldSeeds: 2,
    blurb: 'Heart-shaped leaves and glossy red flowers that last for weeks.',
  },
  calamondin: {
    id: 'calamondin',
    name: 'Calamondin orange',
    hours: 16,
    price: 28,
    trade: { copper: 2, glass: 1 },
    cuttings: 1,
    fieldSeeds: 2,
    blurb: 'A dwarf citrus tree, fragrant white blossom and little orange fruit at the same time.',
  },
};

/** Species visiting birds bring, but the river, otter and trees do not. */
export const BIRD_ONLY: SpeciesId[] = ['orchid'];

/** Species sold only at the farmers market (never found in the river, by the otter or the visitors). */
export const MARKET_ONLY: SpeciesId[] = ['jade', 'anthurium', 'calamondin'];

export const SPECIES_IDS = Object.keys(SPECIES) as SpeciesId[];

/** Seeds take this much longer than cuttings to reach maturity. */
export const SEED_FACTOR = 1.5;

/** Coins for one seed at the delivery box: about an eighth of the grown plant, at least 1. */
export const seedPrice = (species: SpeciesId) => Math.max(1, Math.round(SPECIES[species].price / 8));

export type GrowthStage = 1 | 2 | 3;

export const STAGE_NAMES: Record<GrowthStage, string> = { 1: 'Newly planted', 2: 'Growing', 3: 'Mature' };

/** A plant growing in a pot on the potting table. */
export interface Pot {
  id: number;
  species: SpeciesId;
  /** In-game elapsed hours when planted. */
  plantedAt: number;
  /** In-game hours until mature. */
  hours: number;
  from: 'seed' | 'cutting';
}

/** A bed in the garden field, growing seeds into more seeds. */
export interface Bed {
  species: SpeciesId;
  plantedAt: number;
  hours: number;
}

/** Anything that grows: a pot on the table or a bed in the field. */
type Growing = Pick<Pot, 'plantedAt' | 'hours'>;

export function potProgress(pot: Growing, elapsed: number) {
  return Math.max(0, Math.min(1, (elapsed - pot.plantedAt) / pot.hours));
}

export function potStage(pot: Growing, elapsed: number): GrowthStage {
  const p = potProgress(pot, elapsed);
  return p >= 1 ? 3 : p >= 0.3 ? 2 : 1;
}

/** In-game hours left until mature. */
export function potHoursLeft(pot: Growing, elapsed: number) {
  return Math.max(0, pot.plantedAt + pot.hours - elapsed);
}
