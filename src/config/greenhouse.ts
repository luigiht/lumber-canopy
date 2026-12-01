import type { ItemId } from '@/game/items';

/**
 * The greenhouse, the second building project: it goes up where the log pile sits, beside the garden
 * field. The project starts at the workbench (which makes the starter components), then every stage
 * is built at the plot, the same way as the cabin. Coordinates are in tiles (see config/world.ts);
 * the model is in voxel/models/greenhouse.ts.
 */
export const GREENHOUSE = {
  /**
   * Centre of the building on the ground. z sits on a nav-cell centre line, so the doorway (in the
   * middle of the east wall) and the aisle inside are evenly walkable.
   */
  x: -3.6,
  z: 6.625,
  /** Half-size of the footing (46 × 34 voxels). */
  halfX: 23 / 16,
  halfZ: 17 / 16,
  /** Where the player stands to build: in front of the doorway, on the garden field's side. */
  workSpot: { x: -1.5, z: 6.625 },
  /**
   * Dirt footpath that appears once the greenhouse is finished: from the edge of the cabin clearing,
   * west of the stump, down to the doorway in the east wall. Points are [x, z].
   */
  path: [
    [-1.75, 4.3],
    [-1.5, 5.3],
    [-1.45, 6.0],
    [-1.75, 6.5],
    [-2.3, 6.625],
  ] as [number, number][],
  pathHalfWidth: 0.4,
  /** Where the player stands to tend the pots once it's built: in the aisle between the benches. */
  aisle: [-3.4, 6.625] as [number, number],
  /** Starting the project at the workbench uses these and makes the starter components. */
  start: {
    cost: { driftwood: 4, stone: 8 },
    gives: { plotStakes: 4, footingStones: 8 },
  } as { cost: Partial<Record<ItemId, number>>; gives: Partial<Record<ItemId, number>> },
  /** Clearing the log pile puts its logs in the bag. */
  logs: { driftwood: 6 } as Partial<Record<ItemId, number>>,
  /**
   * Build stages in order, all at the plot; `seconds` of work each (at hammer level 1), `cost` used
   * when work on the stage begins. Copper and glass come in from the frame onward.
   */
  stages: [
    { id: 'clear', name: 'Clear the log pile', seconds: 3, cost: { plotStakes: 4 } },
    { id: 'footing', name: 'Stone footing', seconds: 3, cost: { footingStones: 8 } },
    { id: 'base', name: 'Timber base and floor', seconds: 4.5, cost: { driftwood: 8, scrapWood: 4, nails: 3 } },
    { id: 'frame', name: 'Copper frame', seconds: 5, cost: { copper: 4 } },
    { id: 'glazing', name: 'Glass panels', seconds: 5, cost: { glass: 8, copper: 2 } },
    { id: 'vents', name: 'Vents and door', seconds: 4, cost: { copper: 2, glass: 2, driftwood: 2 } },
    { id: 'benches', name: 'Benches and shelving', seconds: 4.5, cost: { driftwood: 6, copper: 1, glass: 2 } },
  ],
  /**
   * Pots it holds: `potFactor` times what a cabin room holds at most (`roomPots`). The benches have
   * exactly that many places (GREENHOUSE_POTS).
   */
  roomPots: 4,
  potFactor: 1.5,
  /** In-game days for the copper frame to weather from bright to green. */
  patinaDays: 28,
} as const satisfies {
  stages: readonly { id: string; name: string; seconds: number; cost: Partial<Record<ItemId, number>> }[];
  [k: string]: unknown;
};

export type GreenhouseStageId = (typeof GREENHOUSE.stages)[number]['id'];

/** How many pots grow in the greenhouse at once. */
export const GREENHOUSE_CAPACITY = Math.round(GREENHOUSE.roomPots * GREENHOUSE.potFactor);

/** Bench top, in tiles above the ground. */
export const GREENHOUSE_BENCH_TOP = 12 / 16;

/** Where the pots stand on the two benches, as offsets from the centre: back bench first, then the front one. */
export const GREENHOUSE_POTS: [number, number][] = [
  [-0.85, -0.66],
  [-0.2, -0.66],
  [0.45, -0.66],
  [-0.85, 0.66],
  [-0.2, 0.66],
  [0.45, 0.66],
].slice(0, GREENHOUSE_CAPACITY) as [number, number][];

/** The whole plot on the ground. */
export const GREENHOUSE_RECT = {
  minX: GREENHOUSE.x - GREENHOUSE.halfX,
  maxX: GREENHOUSE.x + GREENHOUSE.halfX,
  minZ: GREENHOUSE.z - GREENHOUSE.halfZ,
  maxZ: GREENHOUSE.z + GREENHOUSE.halfZ,
};
