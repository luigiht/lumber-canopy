import type { Season } from './seasons';

/**
 * Seasonal wildlife. Each season one kind of animal visits the valley: ducks on the stream in
 * spring, a heron in the shallows in summer, a fox at the forest edge in autumn and a roe deer in
 * winter. Like the birds, one comes now and then (in daylight, while the player is outdoors), waits a
 * while, and leaves; fed a seed, it eats, leaves a small gift and goes. Feeding each kind once fills
 * its page in the journal's Wildlife chapter. All times are in-game hours.
 */

export type WildlifeId = 'ducks' | 'heron' | 'fox' | 'deer';

/** In season order: also the order of the journal's pages. */
export const WILDLIFE_IDS: WildlifeId[] = ['ducks', 'heron', 'fox', 'deer'];

export const WILDLIFE_BY_SEASON: Record<Season, WildlifeId> = {
  Spring: 'ducks',
  Summer: 'heron',
  Autumn: 'fox',
  Winter: 'deer',
};

export const WILDLIFE = {
  /** How long a visitor waits to be fed before leaving. */
  stayHours: 4,
  /** Until the next visitor, after one left unfed or after one was fed (random in the range). */
  afterMissed: [14, 24] as const,
  afterFed: [24, 40] as const,
  /** The first visitor of a game (or of an older save) comes this many hours in. */
  firstHours: 6,
};

/**
 * Where a visitor can be.
 * - `stream`: on or in the water, `offset` tiles across from the stream's centre line at `z`
 *   (negative is the cabin's side); the player stands on the bank on `bank`'s side.
 * - `land`: at (x, z); it walks in from `from` (past the edge of the play area) and back out that way.
 */
export type WildSpot =
  | { on: 'stream'; z: number; offset: number; bank: 1 | -1 }
  | { on: 'land'; x: number; z: number; stand: [number, number]; from: [number, number] };

export interface WildlifeDef {
  /** The journal page's title. */
  name: string;
  /** Pixel icon (ui/pixelIcons.ts). */
  icon: string;
  /** Shown in the feeding panel and on the journal page. */
  blurb: string;
  /** Where it's seen, for the journal: "Visits in spring, on the stream." */
  place: string;
  /** What it leaves, for the journal. */
  gifts: string;
  /** Visits only between these hours (and in daylight). */
  hours: [number, number];
  /** Flies in and out (birds) or walks in from the forest. */
  move: 'fly' | 'walk';
  /** Toast when it arrives. */
  arrive: string;
  /** The world marker's label. */
  feedLabel: string;
  /** Toast when fed. */
  takes: string;
  /** Toast with its gift: `{n}` and `{name}`. */
  gift: string;
  spots: WildSpot[];
}

export const WILDLIFE_DEFS: Record<WildlifeId, WildlifeDef> = {
  ducks: {
    name: 'Ducks',
    icon: 'duck',
    blurb: 'A pair of mallards paddling in the slow water below the bridge, dabbling for anything that floats by.',
    place: 'on the river',
    gifts: 'Leaves driftwood or rope at the bank, and now and then a seed caught in the reeds.',
    hours: [7, 18],
    move: 'fly',
    arrive: 'A pair of ducks has landed on the river. They look hungry: feed them a seed.',
    feedLabel: 'Feed the ducks',
    takes: 'The ducks gobble up the seed.',
    gift: 'The ducks nudge something to the bank for you: {n} × {name}.',
    spots: [
      { on: 'stream', z: 3.4, offset: -0.1, bank: -1 },
      { on: 'stream', z: 6.2, offset: -0.1, bank: -1 },
    ],
  },
  heron: {
    name: 'Grey heron',
    icon: 'heron',
    blurb: 'A tall grey heron wading in the shallows, still as a post until something moves.',
    place: 'in the shallows',
    gifts: 'Turns up bits of glass and scrap in the shallows, and now and then copper.',
    hours: [6, 19],
    move: 'fly',
    arrive: 'A heron is standing in the shallows. Offer it a seed and see what it does.',
    feedLabel: 'Feed the heron',
    takes: 'The heron snaps up the seed.',
    gift: 'The heron stirs something up from the shallows: {n} × {name}.',
    spots: [
      { on: 'stream', z: -6.1, offset: -0.35, bank: -1 },
      { on: 'stream', z: 9.6, offset: -0.35, bank: -1 },
    ],
  },
  fox: {
    name: 'Red fox',
    icon: 'fox',
    blurb: 'A red fox sitting at the edge of the trees, ears up, watching you with bright eyes.',
    place: 'at the forest edge',
    gifts: 'Digs up old nails and scrap it had cached, and now and then a seed.',
    hours: [13, 19],
    move: 'walk',
    arrive: 'A fox is watching from the edge of the forest. It might take a seed from you.',
    feedLabel: 'Feed the fox',
    takes: 'The fox takes the seed and trots a little way off.',
    gift: 'The fox digs something up and leaves it for you: {n} × {name}.',
    spots: [
      { on: 'land', x: -9.4, z: 1.2, stand: [-8.2, 1.4], from: [-14, 0.4] },
      { on: 'land', x: -9.2, z: -5.2, stand: [-8.0, -5.0], from: [-13.5, -7] },
    ],
  },
  deer: {
    name: 'Roe deer',
    icon: 'deer',
    blurb: 'A roe deer in its grey winter coat, nosing through the snow for something green.',
    place: 'at the meadow’s edge',
    gifts: 'Drops twigs it has browsed, and now and then a cutting from a branch.',
    hours: [8, 15],
    move: 'walk',
    arrive: 'A roe deer has come out of the trees. It looks hungry: feed it a seed.',
    feedLabel: 'Feed the deer',
    takes: 'The deer nibbles the seed from your hand.',
    gift: 'The deer leaves something behind as it browses: {n} × {name}.',
    spots: [
      { on: 'land', x: -8.5, z: 4.5, stand: [-7.3, 4.1], from: [-13.5, 6.5] },
      { on: 'land', x: 2.0, z: -7.4, stand: [2.4, -6.2], from: [0.5, -13.5] },
    ],
  },
};
