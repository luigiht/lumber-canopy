import type { ItemId } from '@/game/items';

/**
 * The spire house: an old stone-and-timber manor in ruins on the lake's west shore, across the water
 * from the market. The player rebuilds it stage by stage, like the cabin and the greenhouse, and then
 * fills its rooms with plants. Its shape follows the concept model in
 * context/environment/Spire House Voxel.html; the voxel model is in voxel/models/spireHouse.ts.
 *
 * The model is laid out in that file's units ("model units"): x across the front (left wing at -x,
 * right wing at +x), z out of the front (the stairs at +z), y up. It's placed with its front facing
 * the lake (+x in the lake's tiles), so model +z is world +x and model +x is world -z.
 */
export const SPIRE_HOUSE = {
  /** Where the model's origin (the middle of the terrace, under the tower's front) stands, in lake tiles. */
  x: -16.6,
  // The front door (model x -0.4) faces the west shore jetty straight across the steps.
  z: 6.0,
  /**
   * Tiles per model unit: its doors are the cabin's height and its rooms match the interior's layout
   * (config/houseInterior.ts, also half a tile to the unit). The model's voxels are 1/16 tile, so
   * this times 16 is whole.
   */
  scale: 0.5,
  /** The terrace's extent in model units: the whole footprint. */
  terrace: { minX: -15, maxX: 15, minZ: -5.5, maxZ: 9 },
  /** The front steps down from the terrace's front edge: how many, and each tread's depth (model units). */
  steps: { count: 3, depth: 0.65 },
  /** Where the player stands to build, and to go in once it's built: at the foot of the front steps. */
  workSpot: { x: -10.85, z: 6.2 },
  /** The old footpath from the front steps onto the west shore jetty. Points are [x, z] in lake tiles. */
  path: [
    [-10.95, 6.2],
    [-10.5, 6.2],
  ] as [number, number][],
  /**
   * Build stages in order, all at the front steps; `seconds` of work each (at hammer level 1), `cost`
   * used when work on the stage begins. Clearing the rubble gives back `rubble`.
   */
  stages: [
    { id: 'clear', name: 'Clear the rubble', seconds: 3.5, cost: { rope: 2 } },
    { id: 'terrace', name: 'Terrace and steps', seconds: 4, cost: { stone: 16 } },
    { id: 'walls', name: 'Stone walls', seconds: 5, cost: { stone: 24, nails: 4 } },
    { id: 'tower', name: 'Tower and gallery', seconds: 5.5, cost: { stone: 16, driftwood: 8, nails: 4 } },
    { id: 'timber', name: 'Timber storeys', seconds: 5, cost: { driftwood: 16, scrapWood: 10, nails: 6 } },
    { id: 'windows', name: 'Windows, doors and balcony', seconds: 5, cost: { glass: 10, scrapWood: 6, metal: 2 } },
    { id: 'roofs', name: 'Roofs, spire and turrets', seconds: 6, cost: { stone: 12, metal: 6, copper: 2 } },
    { id: 'finish', name: 'Chimneys, lamps and weather vane', seconds: 4, cost: { copper: 2, rope: 2, glass: 2 } },
  ],
  /** What clearing the rubble gives back. */
  rubble: { stone: 10, driftwood: 4 } as Partial<Record<ItemId, number>>,
} as const satisfies {
  stages: readonly { id: string; name: string; seconds: number; cost: Partial<Record<ItemId, number>> }[];
  [k: string]: unknown;
};

export type SpireStageId = (typeof SPIRE_HOUSE.stages)[number]['id'];

/** A point in model units to lake tiles (ground plane). */
export function spireToWorld(mx: number, mz: number): [number, number] {
  const S = SPIRE_HOUSE.scale;
  return [SPIRE_HOUSE.x + mz * S, SPIRE_HOUSE.z - mx * S];
}

/** How far out the front steps reach (model z): everything the house has stops here. */
export const SPIRE_STEPS_TIP = SPIRE_HOUSE.terrace.maxZ + SPIRE_HOUSE.steps.count * SPIRE_HOUSE.steps.depth;

/** The whole plot (terrace and front steps) on the ground, in lake tiles. */
export const SPIRE_HOUSE_RECT = (() => {
  const { terrace } = SPIRE_HOUSE;
  const [x0, z0] = spireToWorld(terrace.maxX, terrace.minZ);
  const [x1, z1] = spireToWorld(terrace.minX, SPIRE_STEPS_TIP);
  return { minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1) };
})();

/** The front door, where it opens onto the porch (for the door station's marker), in lake tiles. */
export const SPIRE_HOUSE_DOOR = (() => {
  const [x, z] = spireToWorld(-0.4, 6.6);
  return { x, z };
})();
