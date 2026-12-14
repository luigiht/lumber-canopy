import { WORLD, type WorldConfig } from './world';
import { SPIRE_HOUSE, SPIRE_HOUSE_RECT } from './spireHouse';

/**
 * The lake: a second outdoor area, reached by canoe down the river from the valley (see
 * docs/DECISIONS.md, "The lake is a second scene"). Like the valley it's laid out around the origin,
 * in tiles. The river comes in from the back (-z) and opens into a big lake; the farmers market
 * stands in a clearing on the shore by the river mouth.
 */

/**
 * A jetty: a plank deck from the shore out over the water, along x. `shore` is its land end, `tip` its
 * end over the water; the canoe moors just past the tip.
 */
export interface JettySpec {
  id: string;
  name: string;
  shore: number;
  tip: number;
  z: number;
}

/** Deck half-width and how far above the water's edge it sits, in tiles. */
export const JETTY = { halfWidth: 0.34, deckY: 0.06 };

/** Where a jetty's moored canoe floats: across the end of the tip, at right angles to the deck. */
export const berthOf = (j: JettySpec): [number, number] => [j.tip + Math.sign(j.tip - j.shore) * 0.5, j.z];

/** The valley's jetty, off the cabin-side bank a little downstream of the bridge. */
export const VALLEY_JETTY: JettySpec = { id: 'canoeJetty', name: 'Canoe jetty', shore: 5.55, tip: 6.85, z: 9.6 };

export const LAKE_JETTIES: JettySpec[] = [
  // By the river mouth, below the market: where the canoe lands from the valley and leaves for home.
  { id: 'berth:market', name: 'Market jetty', shore: 6.4, tip: 4.7, z: -1.6 },
  // Across the lake, on the far west shore.
  { id: 'berth:far', name: 'West shore jetty', shore: -10.5, tip: -9.0, z: 6.2 },
];

/** The two market stalls, facing the path down to the jetty (-x). The player stands in front. */
export const MARKET_STALLS = [
  { id: 'market:plants', name: 'Plant stall', stall: 'plants' as const, x: 9.6, z: -3.4, awning: 0x5f8a3f },
  { id: 'market:goods', name: 'Goods stall', stall: 'goods' as const, x: 9.8, z: 0.4, awning: 0xb8432a },
];

/** Lanterns around the market (lit at night). */
export const MARKET_LANTERNS: [number, number][] = [
  [7.6, -4.8],
  [7.8, 1.9],
  [6.9, -0.4],
];

/** Paddling into the river mouth (from the lake) starts the trip home. */
export const RIVER_MOUTH = { x: 3.35, z: -7.6, r: 1.1 };

/** The canoe trip between the valley and the lake. */
export const TRIP = {
  /** Seconds drifting downstream in the valley before the screen fades. */
  floatSeconds: 8,
  /** The overlay's fade, in milliseconds (matches .trip in ui.module.css). */
  fadeMs: 1000,
  /** Seconds floating in at the other end. */
  arriveSeconds: 4.5,
  /** Where the canoe enters the lake area, upstream on its river. */
  lakeEntryZ: -19,
  /** Follow the river this far before turning across open water to the market jetty. */
  lakeDockApproachZ: -3,
  /** How far down the valley's river it drifts before the fade. */
  valleyExitZ: 19,
};

/** Tiles of level ground round the spire house's terrace (it stands 0.45 tiles high). */
const SPIRE_APRON = 1.5;

const SPOTS_CLEAR = [
  ...LAKE_JETTIES.map((j) => ({ x: j.shore, z: j.z, r: 1.1 })),
  ...MARKET_STALLS.flatMap((s) => [
    { x: s.x, z: s.z, r: 1.6 },
    { x: s.x - 1.4, z: s.z, r: 0.8 },
  ]),
  ...MARKET_LANTERNS.map(([x, z]) => ({ x, z, r: 0.35 })),
  // The path from the market jetty up to the stalls.
  { x: 7.4, z: -1.6, r: 1.0 },
  { x: 8.4, z: -1.5, r: 1.0 },
  // The spire house's plot, with a margin round it, and its old path to the west shore jetty.
  ...(() => {
    const r = SPIRE_HOUSE_RECT;
    const spots: { x: number; z: number; r: number }[] = [];
    for (let x = r.minX - 0.4; x <= r.maxX + 0.8; x += 1) for (let z = r.minZ - 0.6; z <= r.maxZ + 0.6; z += 1) spots.push({ x, z, r: 1.1 });
    return spots;
  })(),
  ...SPIRE_HOUSE.path.map(([x, z]) => ({ x, z, r: 0.9 })),
];

export const LAKE: WorldConfig = {
  ...WORLD,
  seed: 4242,
  valley: false,
  // The market clearing on the east shore, by the river mouth.
  clearing: { x: 9.4, z: -1.6, rx: 3.4, rz: 4.2, noise: 0.8 },
  stream: {
    ...WORLD.stream,
    points: [
      [9.0, -50],
      [8.0, -42],
      [6.6, -34],
      [7.4, -27],
      [6.0, -20],
      [5.0, -14],
      [4.0, -9.5],
      [2.8, -6.0],
      [1.0, -2.0],
    ],
    // One level all the way: no falls between the river and the lake.
    steps: [{ zBelow: Infinity, level: -0.125 }],
  },
  ledge: { zBelow: -999, reach: 0, noise: 0 },
  // The west shore stops short of the spire house's front steps.
  lake: { x: -1.5, z: 3, rx: 9, rz: 8.5, noise: 1.2, islands: [] },
  // No road here: a far-off dummy keeps the shaders that read it happy. The one footpath is the spire
  // house's, from its front steps to the west shore jetty.
  road: { base: 999, waves: [[0, 0, 0], [0, 0, 0]], halfWidth: 0, paths: [SPIRE_HOUSE.path], pathHalfWidth: 0.32 },
  keepClear: SPOTS_CLEAR,
  // The spire house's plot is levelled into the rising shore behind it, with a level apron round the
  // back and ends before the hill climbs again, so the ground never rises over the terrace's stone.
  flat: [
    {
      ...SPIRE_HOUSE_RECT,
      minX: SPIRE_HOUSE_RECT.minX - SPIRE_APRON,
      minZ: SPIRE_HOUSE_RECT.minZ - SPIRE_APRON,
      maxZ: SPIRE_HOUSE_RECT.maxZ + SPIRE_APRON,
      ease: 2.5,
    },
  ],
  placements: [
    // Boulders and trees along the shore.
    { model: 'boulders', x: 4.6, z: 8.8, rot: 1 },
    { model: 'smallBoulders', x: -8.9, z: 11.4 },
    { model: 'boulders', x: -8.6, z: -6.7, rot: 2 },
    { model: 'smallBoulders', x: 1.6, z: 12.4 },
    { model: 'broadleaf', x: -8.4, z: -7.6 },
    { model: 'broadleaf', x: 11.6, z: 4.6 },
  ],
  scatter: [
    { model: 'pine', count: 70, spacing: 1.55, zone: 'lakeForest' },
    { model: 'bush', count: 12, spacing: 1.0, zone: 'clearingRim' },
    { model: 'bush', count: 16, spacing: 1.0, zone: 'streamBank' },
    { model: 'pebble', count: 30, spacing: 0, zone: 'streamBank' },
    { model: 'grassTuft', count: 130, spacing: 0, zone: 'anywhereGrass' },
    { model: 'flowerTuft', count: 80, spacing: 0, zone: 'anywhereGrass' },
    { model: 'flowerTuft', count: 40, spacing: 0, zone: 'streamBank' },
    { model: 'pineOuter', count: 300, spacing: 1.45, zone: 'outerForest' },
    { model: 'bush', count: 50, spacing: 0.9, zone: 'outerMeadow' },
    { model: 'grassTuft', count: 140, spacing: 0, zone: 'outerMeadow' },
    { model: 'pineOuter', count: 1150, spacing: 1.6, zone: 'farForest' },
    { model: 'bush', count: 90, spacing: 0.9, zone: 'farStreamBank' },
    { model: 'pebble', count: 120, spacing: 0, zone: 'farStreamBank' },
    { model: 'smallBoulders', count: 35, spacing: 1.0, zone: 'farStreamBank' },
    { model: 'grassTuft', count: 350, spacing: 0, zone: 'farMeadow' },
    { model: 'flowerTuft', count: 180, spacing: 0, zone: 'farMeadow' },
  ],
};
