/**
 * The cabin interior, shown as a cutaway once the cabin is built. It's its own little scene centred
 * on the origin (the outdoors is hidden while you're inside). Units are tiles.
 *
 *   Ground floor (y = FLOOR_Y[0]): living room on the left (x < KITCHEN_X), kitchen on the right,
 *   stairs along the right wall up to the bedroom loft over the back half (z < LOFT_EDGE_Z).
 *   The default camera looks from the front-right (+x, +z), so the back and left walls stay up.
 */

export type Floor = 0 | 1;
export type Room = 'living' | 'kitchen' | 'bedroom';

export const ROOM_NAMES: Record<Room, string> = { living: 'Living room', kitchen: 'Kitchen', bedroom: 'Bedroom' };

export const INTERIOR = {
  /** Inside faces of the outer walls: a roomy 10 × 8 tile open plan. */
  minX: -5,
  maxX: 5,
  minZ: -4,
  maxZ: 4,
  wallThickness: 0.25,
  /** Top of the outer walls; the gable ends rise higher to the roof peak (see `gableHeight`). */
  wallHeight: 6.5,
  /** Extra height of the back gable's triangle above the wall, under the roof beams. */
  gableHeight: 3,
  /** Standing height of each floor. */
  floorY: [0.25, 3.25] as const,
  /** The loft covers the back half: z from minZ to here. */
  loftEdgeZ: 0,
  /** Living room left of this, kitchen right of it. */
  kitchenX: 1.2,
  /** Stairs run along the right wall, rising from the front (z = stairs.z1) to the loft edge. */
  stairs: { x0: 3.85, x1: 4.9, z0: 0, z1: 3.0, steps: 12 },
  /** Front door opening in the +z wall. */
  door: { x0: 0.7, x1: 1.7, height: 2.2 },
};

export interface Block {
  floor: Floor;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** The stepped plant stand on the living room's left wall: the low step toward the front (+z). */
export const PLANT_STAND = { z: -2.0, low: 8 / 16, high: 16 / 16 };
/**
 * The low bookcase on the living room's left wall, between the fireplace and the front corner: waist
 * high and two tiles long, with two pots side by side on top (`top` tiles up, `spread` either side).
 */
export const BOOKCASE = { z: 2.7, top: 18 / 16, spread: 0.5 };
/** The little lamp table toward the living room's front corner. */
export const SIDE_TABLE = { x: -2.95, z: 3.6 };
/**
 * A mid-century lounge chair and ottoman on the open floor inside the front door, turned to face the
 * fireplace. On the chair's right (as you sit in it) stands a small low table with a pot on top
 * (`top` tiles up). `facing` is the chair's turn about y (its seat faces +z before turning).
 */
const LOUNGE_CHAIR = { x: -2.1, z: 2.6 };
/** Which way the chair faces: towards the fire. */
const LOUNGE_DIR = (() => {
  const dx = -4.4 - LOUNGE_CHAIR.x;
  const dz = 0.7 - LOUNGE_CHAIR.z;
  const n = Math.hypot(dx, dz);
  return { x: dx / n, z: dz / n };
})();
/** Its right hand, as you sit in it. */
const LOUNGE_RIGHT = { x: -LOUNGE_DIR.z, z: LOUNGE_DIR.x };
const fromChair = (ahead: number, right: number) => ({
  x: LOUNGE_CHAIR.x + LOUNGE_DIR.x * ahead + LOUNGE_RIGHT.x * right,
  z: LOUNGE_CHAIR.z + LOUNGE_DIR.z * ahead + LOUNGE_RIGHT.z * right,
});

export const LOUNGE = {
  chair: LOUNGE_CHAIR,
  ottoman: fromChair(1.05, 0),
  table: { ...fromChair(-0.05, 0.95), top: 8 / 16 },
  facing: Math.atan2(LOUNGE_DIR.x, LOUNGE_DIR.z),
};
/**
 * The green armchair off the coffee table's front-right corner (the one away from the fireplace),
 * turned to face that corner. `facing` is its turn about y (it faces +z before turning).
 */
const ARMCHAIR_AT = { x: -1.05, z: -0.25 };
const TABLE_CORNER = { x: -1.85, z: -1.1 };
export const ARMCHAIR = { ...ARMCHAIR_AT, facing: Math.atan2(TABLE_CORNER.x - ARMCHAIR_AT.x, TABLE_CORNER.z - ARMCHAIR_AT.z) };
/** The open shelving rack on the kitchen's right wall, a pot on top. */
export const KITCHEN_RACK = { z: -0.95, top: 18 / 16 };

/** Furniture footprints the player walks around. */
export const FURNITURE_BLOCKS: Block[] = [
  // Living room
  { floor: 0, minX: -3.65, maxX: -1.35, minZ: -4, maxZ: -3.05 }, // sofa
  { floor: 0, minX: -3.15, maxX: -1.85, minZ: -1.85, maxZ: -1.1 }, // coffee table
  { floor: 0, minX: -5, maxX: -3.95, minZ: -0.3, maxZ: 1.7 }, // stone fireplace
  { floor: 0, minX: ARMCHAIR.x - 0.45, maxX: ARMCHAIR.x + 0.45, minZ: ARMCHAIR.z - 0.45, maxZ: ARMCHAIR.z + 0.45 }, // armchair
  { floor: 0, minX: -0.75, maxX: 0.05, minZ: -4, maxZ: -3.55 }, // bookshelf
  { floor: 0, minX: LOUNGE.chair.x - 0.45, maxX: LOUNGE.chair.x + 0.45, minZ: LOUNGE.chair.z - 0.45, maxZ: LOUNGE.chair.z + 0.45 }, // lounge chair
  { floor: 0, minX: LOUNGE.ottoman.x - 0.3, maxX: LOUNGE.ottoman.x + 0.3, minZ: LOUNGE.ottoman.z - 0.3, maxZ: LOUNGE.ottoman.z + 0.3 }, // ottoman
  { floor: 0, minX: LOUNGE.table.x - 0.3, maxX: LOUNGE.table.x + 0.3, minZ: LOUNGE.table.z - 0.3, maxZ: LOUNGE.table.z + 0.3 }, // small table by the lounge chair
  { floor: 0, minX: SIDE_TABLE.x - 0.25, maxX: SIDE_TABLE.x + 0.25, minZ: SIDE_TABLE.z - 0.25, maxZ: SIDE_TABLE.z + 0.25 }, // side table
  { floor: 0, minX: -5, maxX: -4.5, minZ: BOOKCASE.z - 1.0, maxZ: BOOKCASE.z + 1.0 }, // low bookcase by the fireplace
  { floor: 0, minX: -5, maxX: -4.42, minZ: PLANT_STAND.z - 0.95, maxZ: PLANT_STAND.z + 0.95 }, // stepped plant stand
  // Kitchen
  { floor: 0, minX: 1.45, maxX: 4.95, minZ: -4, maxZ: -3.35 }, // counter
  { floor: 0, minX: 1.6, maxX: 3.0, minZ: 0.4, maxZ: 1.3 }, // table
  { floor: 0, minX: 2.0, maxX: 2.6, minZ: -0.2, maxZ: 0.3 }, // chair
  { floor: 0, minX: 2.0, maxX: 2.6, minZ: 1.4, maxZ: 1.9 }, // chair
  { floor: 0, minX: 4.45, maxX: 5, minZ: KITCHEN_RACK.z - 0.65, maxZ: KITCHEN_RACK.z + 0.65 }, // open shelving rack
  { floor: 0, minX: 3.85, maxX: 5, minZ: 0, maxZ: 2.85 }, // stairs (the bottom step is the way up)
  // Bedroom loft
  { floor: 1, minX: -5, maxX: -4.5, minZ: -3.95, maxZ: -1.95 }, // low bookshelf on the left wall
  { floor: 1, minX: -3.2, maxX: -1.2, minZ: -4, maxZ: -1.85 }, // bed (walkway between it and the bookshelf)
  { floor: 1, minX: -3.97, maxX: -3.33, minZ: -4, maxZ: -3.35 }, // left nightstand
  { floor: 1, minX: -1.05, maxX: -0.35, minZ: -4, maxZ: -3.35 }, // right nightstand
  { floor: 1, minX: 1.65, maxX: 3.15, minZ: -4, maxZ: -3.45 }, // sideboard under the back window
  { floor: 1, minX: 3.35, maxX: 5, minZ: -4, maxZ: -3.4 }, // wardrobe in the back-right corner
  { floor: 1, minX: 0.3, maxX: 1.2, minZ: -1.6, maxZ: -0.7 }, // reading chair
];

/** Where the stairs and the door are used from, per floor. */
export const INTERIOR_SPOTS = {
  stairsBottom: { x: 4.35, z: 3.35, floor: 0 as Floor },
  stairsTop: { x: 4.35, z: -0.65, floor: 1 as Floor },
  // Just inside the front door, where you step in and out.
  door: { x: 1.2, z: 3.75, floor: 0 as Floor },
};

export interface InteriorSlot {
  room: Room;
  floor: Floor;
  x: number;
  z: number;
  /** Height of the surface the pot sits on (floor, counter, table, nightstand). */
  y: number;
  /** Where the player stands to place or pick up the plant. */
  spot: [number, number];
  /**
   * On a floating shelf fixed to this wall (`y` is the shelf's top). The shelf and its plant stay
   * visible when the wall is cut away for the camera.
   */
  wall?: 'back' | 'left';
}

const [G, L] = INTERIOR.floorY;

/**
 * Plant placeholders: on the floor and on furniture, the plant stand, the kitchen rack and floating
 * wall shelves. Index order is saved, so new spots only ever go on the end.
 */
export const INTERIOR_SLOTS: InteriorSlot[] = [
  { room: 'living', floor: 0, x: -4.6, z: -3.6, y: G, spot: [-4.3, -2.7] },
  { room: 'living', floor: 0, x: -3.85, z: 3.55, y: G, spot: [-3.3, 3.1] },
  { room: 'living', floor: 0, x: 0.6, z: -3.0, y: G, spot: [0.6, -2.3] },
  { room: 'kitchen', floor: 0, x: 2.0, z: -3.7, y: G + 15 / 16, spot: [2.0, -2.9] },
  { room: 'kitchen', floor: 0, x: 2.3, z: 0.85, y: G + 12 / 16, spot: [1.2, 0.85] },
  { room: 'kitchen', floor: 0, x: 4.6, z: -2.7, y: G, spot: [4.1, -2.7] },
  { room: 'bedroom', floor: 1, x: -4.6, z: -1.3, y: L, spot: [-4.0, -1.3] },
  // On top of the low bookshelf, either side of the record player.
  { room: 'bedroom', floor: 1, x: -4.78, z: -3.55, y: L + 18 / 16, spot: [-4.1, -3.45] },
  // On the sideboard under the back window.
  { room: 'bedroom', floor: 1, x: 2.4, z: -3.72, y: L + 12 / 16, spot: [2.4, -2.95] },
  { room: 'bedroom', floor: 1, x: -4.78, z: -2.35, y: L + 18 / 16, spot: [-4.1, -2.35] },
  // Added later, so they come after the first ten (saves keep plants by spot number). Keep the total
  // away from 23 slots: that was the old layout, which saves migrate (see game/save.ts).
  // The stepped plant stand on the living room's left wall.
  { room: 'living', floor: 0, x: -4.72, z: PLANT_STAND.z + 0.5, y: G + PLANT_STAND.low, spot: [-3.95, -1.5] },
  { room: 'living', floor: 0, x: -4.72, z: PLANT_STAND.z - 0.45, y: G + PLANT_STAND.high, spot: [-3.95, -2.45] },
  // Floating shelves either side of the back window, above the sofa.
  { room: 'living', floor: 0, x: -3.55, z: -3.78, y: G + 1.18, spot: [-3.55, -2.75], wall: 'back' },
  { room: 'living', floor: 0, x: -1.3, z: -3.78, y: G + 1.18, spot: [-1.3, -2.75], wall: 'back' },
  // On top of the kitchen's open shelving rack.
  { room: 'kitchen', floor: 0, x: 4.72, z: KITCHEN_RACK.z, y: G + KITCHEN_RACK.top, spot: [4.0, -0.95] },
  // Floating shelves on the bedroom's back wall: one between the bed and the sideboard, one above
  // the right-hand bedside table (clear of its lamp).
  { room: 'bedroom', floor: 1, x: 0.65, z: -3.78, y: L + 1.0, spot: [0.65, -2.75], wall: 'back' },
  { room: 'bedroom', floor: 1, x: -0.7, z: -3.78, y: L + 1.8, spot: [-0.7, -2.75], wall: 'back' },
  // A floating shelf on the bedroom's left wall, near the loft railing.
  { room: 'bedroom', floor: 1, x: -4.78, z: -0.75, y: L + 1.9, spot: [-3.8, -0.6], wall: 'left' },
  // Two pots side by side on top of the low bookcase by the fireplace.
  { room: 'living', floor: 0, x: -4.78, z: BOOKCASE.z - BOOKCASE.spread, y: G + BOOKCASE.top, spot: [-4.05, 2.2] },
  { room: 'living', floor: 0, x: -4.78, z: BOOKCASE.z + BOOKCASE.spread, y: G + BOOKCASE.top, spot: [-4.05, 3.0] },
  // On the small table beside the lounge chair.
  { room: 'living', floor: 0, x: LOUNGE.table.x, z: LOUNGE.table.z, y: G + LOUNGE.table.top, spot: [LOUNGE.table.x + 0.45, LOUNGE.table.z + 0.6] },
];

/** Is (x,z) open floor on this level (inside the walls, off the furniture)? */
export function interiorWalkable(floor: Floor, x: number, z: number) {
  const { minX, maxX, minZ, maxZ, loftEdgeZ } = INTERIOR;
  const pad = 0.15;
  if (x < minX + pad || x > maxX - pad || z < minZ + pad) return false;
  if (z > (floor === 0 ? maxZ - pad : loftEdgeZ - pad)) return false;
  return !FURNITURE_BLOCKS.some((b) => b.floor === floor && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
}
