/**
 * The cabin interior, shown as a cutaway once the cabin is built. It's its own little scene centred
 * on the origin (the outdoors is hidden while you're inside). Units are tiles.
 *
 *   Ground floor (y = FLOOR_Y[0]): living room on the left (x < KITCHEN_X), kitchen on the right,
 *   stairs along the right wall up to the bedroom loft over the back half (z < LOFT_EDGE_Z).
 *   The default camera looks from the front-right (+x, +z), so the back and left walls stay up.
 *
 *   After the cabin upgrade (see `INTERIOR.wing`): the living room moves into the new wing, open to
 *   the rest of the ground floor (the old left wall comes down there), with the fireplace on the
 *   wing's outer wall, and the old living area becomes the garden room. Upstairs, a corridor along the loft's front edge runs from the
 *   stairs to a door into each bedroom: the main bedroom and the guest bedroom in the wing.
 */

export type Floor = 0 | 1;
/** The guest bedroom is in the wing the cabin upgrade adds; the garden room is the old living area. */
export type Room = 'living' | 'kitchen' | 'bedroom' | 'garden' | 'guest';

export const ROOM_NAMES: Record<Room, string> = {
  living: 'Living room',
  kitchen: 'Kitchen',
  bedroom: 'Bedroom',
  garden: 'Garden room',
  guest: 'Guest bedroom',
};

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
  /**
   * The wing the cabin upgrade adds (config/cabinUpgrade.ts), beyond the left wall: x from `minX` of
   * the wing to the cabin's `minX`, the full depth downstairs (the living room) and, like the main
   * loft, the back half upstairs (the guest bedroom). Downstairs the old left wall comes down, so the
   * living room opens onto the rest of the ground floor; upstairs it stays between the bedrooms, with
   * the guest bedroom's door through it (`loftDoor`, a z range, `doorHeight` tiles tall) at the end of
   * the corridor.
   *
   * The guest bedroom is walled off from the living room below too: along the loft's edge, where the
   * main loft has its railing, it has a wall (`wallThickness` thick, just inside the edge).
   *
   * `corridor`: upstairs, a wall across the main loft (centred on `z`, `wallThickness` thick) closes
   * the main bedroom off from a corridor along the railing; its door spans `door.x0`..`door.x1`.
   */
  wing: {
    minX: -9,
    loftDoor: { z0: -0.85, z1: -0.25 },
    doorHeight: 2.2,
    corridor: { z: -1.0, door: { x0: 2.7, x1: 3.6 } },
  },
};

export interface Block {
  floor: Floor;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** The stepped plant stand on the living room's left wall: the low step toward the front (+z). */
export const PLANT_STAND = { z: -1.5, low: 8 / 16, high: 16 / 16 };
/** The guest bedroom's bed (head to the back wall), its bedside table, and a low chest by the partition. */
export const GUEST_BED = { x: -7.25, nightstandX: -8.62, chestX: -5.85 };

/**
 * A guest staying the night (config/guests.ts), in the guest bedroom: sitting up in bed reading
 * (`sit`, hips on the pillows) or asleep (`lie`, the feet's end of a figure lying head to the
 * pillow), and the thank-you gift left on the chest, beside the lamp, the morning after.
 */
export const GUEST_ROOM = {
  sit: { x: GUEST_BED.x, y: 3.25 + 4 / 16, z: -3.45 },
  lie: { x: GUEST_BED.x, y: 3.25 + 10 / 16, z: -2.475 },
  gift: { x: GUEST_BED.chestX - 0.2, y: 3.25 + 12 / 16, z: -4 + 9 / 32 },
};

/**
 * Where each guest's keepsake goes once they've stayed (ids from config/guests.ts): pictures hang
 * flat on a wall (`face` is the turn about y from facing +z), the bird and the vase stand on
 * furniture. `wall` names the wing wall a picture hangs on: it's cut away with that wall.
 *   - Star chart: the guest bedroom's back wall, above the chest and its lamp.
 *   - Pressed flowers: the same wall, the other side of the window, above the bedside table.
 *   - Trail map: the guest bedroom's outer wall, in the back corner beside the window.
 *   - Painting: on the chimney breast over the living room's mantel.
 *   - Carved bird: on the living room's coffee table, clear of its book.
 *   - Vase: at the end of the kitchen's dining table, clear of its plant.
 */
export const GUEST_KEEPSAKES: Record<
  'trailMap' | 'painting' | 'carvedBird' | 'pressedFlowers' | 'starChart' | 'vase',
  { x: number; y: number; z: number; face: number; wall?: 'wingBack' | 'wingLeft' }
> = {
  starChart: { x: -5.95, y: 3.25 + 1.7, z: -4, face: 0, wall: 'wingBack' },
  pressedFlowers: { x: -8.4, y: 3.25 + 1.95, z: -4, face: 0, wall: 'wingBack' },
  trailMap: { x: -9, y: 3.25 + 1.55, z: -3.1, face: Math.PI / 2, wall: 'wingLeft' },
  painting: { x: -9 + 9 / 16, y: 0.25 + 30 / 16, z: 0.7, face: Math.PI / 2 },
  carvedBird: { x: -6.4, y: 0.25 + 7 / 16, z: 1.0, face: 0 },
  vase: { x: 1.56, y: 0.25 + 12 / 16, z: 0.85, face: 0 },
};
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

/** Turn about y for a seat (which faces +z before turning) to face `to` from `from`. */
const facing = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, to.z - from.z);

/**
 * The living room in the wing, once the cabin upgrade is done, open to the garden room. The fireplace
 * stands against the wing's outer (left) wall, facing the sofa across a coffee table and rug, with
 * clear floor in front of the hearth; the sofa's back is to the garden room. A lounge chair and
 * ottoman face the fire from the front, an armchair from the back, under the loft. Low bookcases
 * stand on the outer wall either side of the fireplace (the front one under the window, a pot on
 * top), and a small table with a pot on top at each end of the sofa.
 */
const WING_FIRE = { x: -8.5, z: 0.7 };
/** Where the seats look: the middle of the fire's opening. */
const FIRE_FRONT = { x: WING_FIRE.x + 0.5, z: WING_FIRE.z };
const WING_LOUNGE_CHAIR = { x: -6.6, z: 3.2 };
const WING_LOUNGE_DIR = (() => {
  const dx = FIRE_FRONT.x - WING_LOUNGE_CHAIR.x;
  const dz = FIRE_FRONT.z - WING_LOUNGE_CHAIR.z;
  const n = Math.hypot(dx, dz);
  return { x: dx / n, z: dz / n };
})();
const WING_ARMCHAIR = { x: -6.8, z: -1.6 };
export const WING_LIVING = {
  fire: WING_FIRE,
  sofa: { x: -5.0, z: WING_FIRE.z },
  coffeeTable: { x: -6.4, z: WING_FIRE.z },
  armchair: { ...WING_ARMCHAIR, facing: facing(WING_ARMCHAIR, FIRE_FRONT) },
  lounge: {
    chair: WING_LOUNGE_CHAIR,
    ottoman: { x: WING_LOUNGE_CHAIR.x + WING_LOUNGE_DIR.x * 1.05, z: WING_LOUNGE_CHAIR.z + WING_LOUNGE_DIR.z * 1.05 },
    facing: Math.atan2(WING_LOUNGE_DIR.x, WING_LOUNGE_DIR.z),
  },
  table: { x: -5.0, z: 2.3, top: 8 / 16 },
  bookcase: { z: -2.5, top: 18 / 16 },
  /**
   * The small table that stood by the old lounge chair, now an end table at the sofa's back end (on
   * its right as you sit), between it and the armchair, a pot on top.
   */
  endTable: { x: -5.0, z: -0.85 },
  /** The shorter low bookcase under the front window, a pot on top. */
  frontBookcase: { z: 3.0, top: 18 / 16, length: 1.5 },
  /** The low bookcase that stood by the old fireplace, moved under the wing's back window. */
  backBookcase: { x: -7.3 },
};

/**
 * The garden room, in the old living area once the cabin upgrade is done: a potting bench under the
 * back window where the sofa stood, and the stepped plant stand (moved off the old left wall) under
 * the front window. The floor between it and the living room is left clear.
 */
export const GARDEN_ROOM = { bench: { x: -2.4 }, plantStand: { x: -1.3 } };

/**
 * The kitchen once the cabin upgrade is done: its tiles reach further in (from `floorFromX`), the
 * dining table is longer, seating four (two chairs a side, `chairs` x offsets from its middle), and a
 * freestanding open shelving unit (`divider`, along z, `length` and `top` tiles) stands where the
 * tiles begin, between it and the garden room, with plants on top and vases on its shelves.
 */
export const KITCHEN_UPGRADED = {
  floorFromX: 0.5,
  table: { x: 2.3, z: 0.85, width: 30 / 16, top: 12 / 16 },
  chairs: [-0.45, 0.45],
  divider: { x: 0.2, z: -0.7, length: 2, top: 22 / 16 },
};

/** The reading chair in the loft: moved into the bedroom, off the corridor, once the corridor is built. */
export const READING_CHAIR = { open: { x: 0.75, z: -1.15 }, corridor: { x: 0.75, z: -1.75 } };

function tableRect() {
  const t = KITCHEN_UPGRADED.table;
  return { minX: t.x - t.width / 2 - 0.05, maxX: t.x + t.width / 2 + 0.05, minZ: t.z - 0.45, maxZ: t.z + 0.45 };
}

const around = (p: { x: number; z: number }, r: number, floor: Floor = 0): Block => ({ floor, minX: p.x - r, maxX: p.x + r, minZ: p.z - r, maxZ: p.z + r });

/** Furniture footprints the player walks around, whatever the layout. */
export const FURNITURE_BLOCKS: Block[] = [
  // Living room (the garden room after the upgrade)
  { floor: 0, minX: -0.75, maxX: 0.05, minZ: -4, maxZ: -3.55 }, // bookshelf
  { floor: 0, minX: SIDE_TABLE.x - 0.25, maxX: SIDE_TABLE.x + 0.25, minZ: SIDE_TABLE.z - 0.25, maxZ: SIDE_TABLE.z + 0.25 }, // side table
  // Kitchen
  { floor: 0, minX: 1.45, maxX: 4.95, minZ: -4, maxZ: -3.35 }, // counter
  { floor: 0, minX: 4.45, maxX: 5, minZ: KITCHEN_RACK.z - 0.65, maxZ: KITCHEN_RACK.z + 0.65 }, // open shelving rack
  { floor: 0, minX: 3.85, maxX: 5, minZ: 0, maxZ: 2.85 }, // stairs (the bottom step is the way up)
  // Bedroom loft
  { floor: 1, minX: -5, maxX: -4.5, minZ: -3.95, maxZ: -1.95 }, // low bookshelf on the left wall
  { floor: 1, minX: -3.2, maxX: -1.2, minZ: -4, maxZ: -1.85 }, // bed (walkway between it and the bookshelf)
  { floor: 1, minX: -3.97, maxX: -3.33, minZ: -4, maxZ: -3.35 }, // left nightstand
  { floor: 1, minX: -1.05, maxX: -0.35, minZ: -4, maxZ: -3.35 }, // right nightstand
  { floor: 1, minX: 1.65, maxX: 3.15, minZ: -4, maxZ: -3.45 }, // sideboard under the back window
  { floor: 1, minX: 3.35, maxX: 5, minZ: -4, maxZ: -3.4 }, // wardrobe in the back-right corner
];

/** Furniture only in the original layout: the living room's, and the reading chair by the loft railing. */
export const OPEN_PLAN_BLOCKS: Block[] = [
  { floor: 0, minX: -3.65, maxX: -1.35, minZ: -4, maxZ: -3.05 }, // sofa
  { floor: 0, minX: -3.15, maxX: -1.85, minZ: -1.85, maxZ: -1.1 }, // coffee table
  { floor: 0, minX: -5, maxX: -3.95, minZ: -0.3, maxZ: 1.7 }, // stone fireplace
  around(ARMCHAIR, 0.45), // armchair
  around(LOUNGE.chair, 0.45), // lounge chair
  around(LOUNGE.ottoman, 0.3), // ottoman
  around(READING_CHAIR.open, 0.45, 1), // reading chair
  { floor: 0, minX: 1.6, maxX: 3.0, minZ: 0.4, maxZ: 1.3 }, // kitchen table
  { floor: 0, minX: 2.0, maxX: 2.6, minZ: -0.2, maxZ: 0.3 }, // chair
  { floor: 0, minX: 2.0, maxX: 2.6, minZ: 1.4, maxZ: 1.9 }, // chair
  around(LOUNGE.table, 0.3), // small table by the lounge chair
  { floor: 0, minX: -5, maxX: -4.5, minZ: BOOKCASE.z - 1.0, maxZ: BOOKCASE.z + 1.0 }, // low bookcase by the fireplace
  { floor: 0, minX: -5, maxX: -4.42, minZ: PLANT_STAND.z - 0.95, maxZ: PLANT_STAND.z + 0.95 }, // stepped plant stand
];

const { corridor: CORRIDOR } = INTERIOR.wing;
const WALL_PAD = 0.15;
// Include body clearance so thin walls cannot fall between navigation-grid rows.
const CORRIDOR_WALL = { minZ: CORRIDOR.z - INTERIOR.wallThickness / 2 - WALL_PAD, maxZ: CORRIDOR.z + INTERIOR.wallThickness / 2 + WALL_PAD };

/** Furniture once the cabin upgrade is done: the garden room, the corridor wall, and the whole wing. */
export const UPGRADED_BLOCKS: Block[] = [
  // Garden room (the old living area)
  { floor: 0, minX: GARDEN_ROOM.bench.x - 0.95, maxX: GARDEN_ROOM.bench.x + 0.95, minZ: -4, maxZ: -3.1 }, // potting bench
  { floor: 0, minX: GARDEN_ROOM.plantStand.x - 0.95, maxX: GARDEN_ROOM.plantStand.x + 0.95, minZ: 3.42, maxZ: 4 }, // stepped plant stand
  around(WING_LIVING.endTable, 0.3), // end table by the sofa
  // Kitchen: the longer table and its four chairs, and the shelving unit dividing it from the garden room
  { floor: 0, ...tableRect() }, // table
  ...KITCHEN_UPGRADED.chairs.flatMap((dx) => [-0.8, 0.8].map((dz) => around({ x: KITCHEN_UPGRADED.table.x + dx, z: KITCHEN_UPGRADED.table.z + dz }, 0.3))), // chairs
  { floor: 0, minX: KITCHEN_UPGRADED.divider.x - 0.3, maxX: KITCHEN_UPGRADED.divider.x + 0.3, minZ: KITCHEN_UPGRADED.divider.z - 1.05, maxZ: KITCHEN_UPGRADED.divider.z + 1.05 }, // shelving unit
  // Loft: the corridor wall, either side of the bedroom door, and the reading chair moved off it
  { floor: 1, minX: INTERIOR.minX, maxX: CORRIDOR.door.x0 + WALL_PAD, ...CORRIDOR_WALL },
  { floor: 1, minX: CORRIDOR.door.x1 - WALL_PAD, maxX: INTERIOR.maxX, ...CORRIDOR_WALL },
  around(READING_CHAIR.corridor, 0.45, 1),
  // Living room (the wing)
  { floor: 0, minX: INTERIOR.wing.minX, maxX: WING_FIRE.x + 0.55, minZ: WING_FIRE.z - 1.0, maxZ: WING_FIRE.z + 1.0 }, // stone fireplace
  { floor: 0, minX: WING_LIVING.sofa.x - 0.5, maxX: WING_LIVING.sofa.x + 0.5, minZ: WING_FIRE.z - 1.15, maxZ: WING_FIRE.z + 1.15 }, // sofa
  { floor: 0, minX: WING_LIVING.coffeeTable.x - 0.4, maxX: WING_LIVING.coffeeTable.x + 0.4, minZ: WING_FIRE.z - 0.65, maxZ: WING_FIRE.z + 0.65 }, // coffee table
  around(WING_ARMCHAIR, 0.45), // armchair
  around(WING_LOUNGE_CHAIR, 0.45), // lounge chair
  around(WING_LIVING.lounge.ottoman, 0.3), // ottoman
  around(WING_LIVING.table, 0.3), // small table by the sofa
  { floor: 0, minX: -9, maxX: -8.5, minZ: WING_LIVING.bookcase.z - 1.0, maxZ: WING_LIVING.bookcase.z + 1.0 }, // low bookcase
  { floor: 0, minX: -9, maxX: -8.5, minZ: WING_LIVING.frontBookcase.z - 0.75, maxZ: WING_LIVING.frontBookcase.z + 0.75 }, // low bookcase under the front window
  { floor: 0, minX: WING_LIVING.backBookcase.x - 1.0, maxX: WING_LIVING.backBookcase.x + 1.0, minZ: -4, maxZ: -3.5 }, // low bookcase under the back window
  // Guest bedroom: the wall along the loft's edge (instead of a railing)
  { floor: 1, minX: INTERIOR.wing.minX, maxX: INTERIOR.minX - INTERIOR.wallThickness, minZ: INTERIOR.loftEdgeZ - INTERIOR.wallThickness - WALL_PAD, maxZ: INTERIOR.loftEdgeZ },
  { floor: 1, minX: GUEST_BED.x - 0.95, maxX: GUEST_BED.x + 0.95, minZ: -4, maxZ: -1.85 }, // bed
  { floor: 1, minX: GUEST_BED.nightstandX - 0.35, maxX: GUEST_BED.nightstandX + 0.35, minZ: -4, maxZ: -3.35 }, // bedside table
  { floor: 1, minX: GUEST_BED.chestX - 0.5, maxX: GUEST_BED.chestX + 0.5, minZ: -4, maxZ: -3.4 }, // low chest by the partition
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
   * visible when the wall is cut away for the camera. In the wing, `left` is the wing's own left wall.
   */
  wall?: 'back' | 'left';
  /** In the wing: only exists once the cabin upgrade is done. */
  expansion?: true;
  /**
   * Where it is (and what room it's in) once the cabin upgrade is done, if that changes: the old
   * living room becomes the garden room, and the loft's corridor moves two bedroom spots.
   */
  upgraded?: Partial<Pick<InteriorSlot, 'room' | 'x' | 'z' | 'y' | 'spot'>>;
}

/** A spot as it is in the layout before or after the cabin upgrade. */
export const slotLayout = (s: InteriorSlot, upgraded: boolean): InteriorSlot => (upgraded && s.upgraded ? { ...s, ...s.upgraded } : s);

const [G, L] = INTERIOR.floorY;
/** The old living room's spots are in the garden room once the cabin upgrade is done. */
const GARDEN: InteriorSlot['upgraded'] = { room: 'garden' };

/**
 * Plant placeholders: on the floor and on furniture, the plant stand, the kitchen rack and floating
 * wall shelves. Index order is saved, so new spots only ever go on the end.
 */
export const INTERIOR_SLOTS: InteriorSlot[] = [
  { room: 'living', floor: 0, x: -4.62, z: -3.78, y: G, spot: [-4.3, -2.75], upgraded: GARDEN },
  { room: 'living', floor: 0, x: -3.85, z: 3.55, y: G, spot: [-3.3, 3.1], upgraded: GARDEN },
  { room: 'living', floor: 0, x: 0.6, z: -3.0, y: G, spot: [0.6, -2.3], upgraded: GARDEN },
  { room: 'kitchen', floor: 0, x: 2.0, z: -3.7, y: G + 15 / 16, spot: [2.0, -2.9] },
  // On the dining table (after the upgrade the table is longer, so you stand a little further off).
  { room: 'kitchen', floor: 0, x: 2.3, z: 0.85, y: G + 12 / 16, spot: [1.2, 0.85], upgraded: { spot: [0.95, 0.85] } },
  { room: 'kitchen', floor: 0, x: 4.6, z: -2.7, y: G, spot: [4.1, -2.7] },
  // By the loft railing; once the corridor wall is there, by the bed's foot instead.
  { room: 'bedroom', floor: 1, x: -4.6, z: -1.3, y: L, spot: [-4.0, -1.3], upgraded: { x: -0.7, z: -1.45, spot: [-0.7, -2.15] } },
  // On top of the low bookshelf, either side of the record player.
  { room: 'bedroom', floor: 1, x: -4.78, z: -3.55, y: L + 18 / 16, spot: [-4.1, -3.45] },
  // On the sideboard under the back window.
  { room: 'bedroom', floor: 1, x: 2.4, z: -3.72, y: L + 12 / 16, spot: [2.4, -2.95] },
  { room: 'bedroom', floor: 1, x: -4.78, z: -2.35, y: L + 18 / 16, spot: [-4.1, -2.35] },
  // Added later, so they come after the first ten (saves keep plants by spot number). Keep the total
  // away from 23 slots: that was the old layout, which saves migrate (see game/save.ts).
  // The stepped plant stand on the living room's left wall.
  // (After the upgrade, it stands under the garden room's front window: the low step to the right.)
  { room: 'living', floor: 0, x: -4.72, z: PLANT_STAND.z + 0.5, y: G + PLANT_STAND.low, spot: [-3.95, PLANT_STAND.z + 0.5], upgraded: { room: 'garden', x: GARDEN_ROOM.plantStand.x + 0.5, z: 3.72, spot: [GARDEN_ROOM.plantStand.x + 0.5, 2.95] } },
  { room: 'living', floor: 0, x: -4.72, z: PLANT_STAND.z - 0.45, y: G + PLANT_STAND.high, spot: [-3.95, PLANT_STAND.z - 0.45], upgraded: { room: 'garden', x: GARDEN_ROOM.plantStand.x - 0.45, z: 3.72, spot: [GARDEN_ROOM.plantStand.x - 0.45, 2.95] } },
  // Floating shelves either side of the back window, above the sofa.
  { room: 'living', floor: 0, x: -3.55, z: -3.78, y: G + 1.18, spot: [-3.55, -2.75], wall: 'back', upgraded: GARDEN },
  { room: 'living', floor: 0, x: -1.3, z: -3.78, y: G + 1.18, spot: [-1.3, -2.75], wall: 'back', upgraded: GARDEN },
  // On top of the kitchen's open shelving rack.
  { room: 'kitchen', floor: 0, x: 4.72, z: KITCHEN_RACK.z, y: G + KITCHEN_RACK.top, spot: [4.0, -0.95] },
  // Floating shelves on the bedroom's back wall: one between the bed and the sideboard, one above
  // the right-hand bedside table (clear of its lamp).
  { room: 'bedroom', floor: 1, x: 0.65, z: -3.78, y: L + 1.0, spot: [0.65, -2.75], wall: 'back' },
  { room: 'bedroom', floor: 1, x: -0.7, z: -3.78, y: L + 1.8, spot: [-0.7, -2.75], wall: 'back' },
  // A floating shelf on the bedroom's left wall, by the loft railing. Once the upgrade is done, the
  // guest bedroom's door is there, so it moves along the wall into the bedroom.
  { room: 'bedroom', floor: 1, x: -4.78, z: -0.75, y: L + 1.9, spot: [-3.8, -0.6], wall: 'left', upgraded: { z: -1.5, spot: [-3.9, -1.5] } },
  // Two pots side by side on top of the low bookcase by the fireplace (after the upgrade, under the
  // wing's back window, in the living room).
  { room: 'living', floor: 0, x: -4.78, z: BOOKCASE.z - BOOKCASE.spread, y: G + BOOKCASE.top, spot: [-4.05, 2.2], upgraded: { x: WING_LIVING.backBookcase.x - BOOKCASE.spread, z: -3.78, spot: [WING_LIVING.backBookcase.x - BOOKCASE.spread, -3.05] } },
  { room: 'living', floor: 0, x: -4.78, z: BOOKCASE.z + BOOKCASE.spread, y: G + BOOKCASE.top, spot: [-4.05, 3.0], upgraded: { x: WING_LIVING.backBookcase.x + BOOKCASE.spread, z: -3.78, spot: [WING_LIVING.backBookcase.x + BOOKCASE.spread, -3.05] } },
  // On the small table beside the lounge chair (after the upgrade, an end table by the wing's sofa,
  // between it and the armchair).
  { room: 'living', floor: 0, x: LOUNGE.table.x, z: LOUNGE.table.z, y: G + LOUNGE.table.top, spot: [LOUNGE.table.x + 0.45, LOUNGE.table.z + 0.6], upgraded: { ...WING_LIVING.endTable, spot: [WING_LIVING.endTable.x - 0.75, WING_LIVING.endTable.z - 0.1] } },
  // The wing (cabin upgrade): the living room downstairs and the guest bedroom in the loft. These
  // only exist once the upgrade is done, so they stay at the end and BASE_DECOR_COUNT leaves them out.
  // On the low bookcase, the small table by the sofa, the floor by the front wall, a back-wall shelf.
  { room: 'living', floor: 0, x: -8.78, z: WING_LIVING.bookcase.z - 0.5, y: G + WING_LIVING.bookcase.top, spot: [-8.1, WING_LIVING.bookcase.z - 0.5], expansion: true },
  { room: 'living', floor: 0, x: WING_LIVING.table.x, z: WING_LIVING.table.z, y: G + WING_LIVING.table.top, spot: [-5.7, 2.3], expansion: true },
  { room: 'living', floor: 0, x: -5.65, z: 3.6, y: G, spot: [-5.65, 2.95], expansion: true },
  { room: 'living', floor: 0, x: -5.7, z: -3.78, y: G + 1.18, spot: [-5.7, -2.75], wall: 'back', expansion: true },
  { room: 'guest', floor: 1, x: GUEST_BED.nightstandX, z: -3.7, y: L + 10 / 16, spot: [-8.62, -2.9], expansion: true },
  { room: 'guest', floor: 1, x: -8.78, z: -0.9, y: L + 1.9, spot: [-7.9, -0.9], wall: 'left', expansion: true },
  // On top of the low bookcase under the living room's front window.
  { room: 'living', floor: 0, x: -8.78, z: WING_LIVING.frontBookcase.z, y: G + WING_LIVING.frontBookcase.top, spot: [-8.1, WING_LIVING.frontBookcase.z], expansion: true },
  // On top of the shelving unit between the garden room and the kitchen: one reached from each side.
  { room: 'garden', floor: 0, x: KITCHEN_UPGRADED.divider.x, z: KITCHEN_UPGRADED.divider.z - 0.5, y: G + KITCHEN_UPGRADED.divider.top, spot: [KITCHEN_UPGRADED.divider.x - 0.7, KITCHEN_UPGRADED.divider.z - 0.5], expansion: true },
  { room: 'kitchen', floor: 0, x: KITCHEN_UPGRADED.divider.x, z: KITCHEN_UPGRADED.divider.z + 0.5, y: G + KITCHEN_UPGRADED.divider.top, spot: [KITCHEN_UPGRADED.divider.x + 0.75, KITCHEN_UPGRADED.divider.z + 0.5], expansion: true },
];

/**
 * Is (x,z) open floor on this level (inside the walls, off the furniture)? With `expanded` (the cabin
 * upgrade done) the wing counts too: open to the rest of the ground floor, and reached upstairs through
 * the guest bedroom's door in the partition. The furniture is then where the upgraded layout has it
 * (the corridor wall upstairs among it).
 */
export function interiorWalkable(floor: Floor, x: number, z: number, expanded = false) {
  const { minX, maxX, minZ, maxZ, loftEdgeZ, wallThickness, wing } = INTERIOR;
  const pad = WALL_PAD;
  const left = expanded ? wing.minX : minX;
  if (x < left + pad || x > maxX - pad || z < minZ + pad) return false;
  if (z > (floor === 0 ? maxZ - pad : loftEdgeZ - pad)) return false;
  if (expanded && floor === 1 && x > minX - wallThickness - pad && x < minX + pad) {
    if (z < wing.loftDoor.z0 + pad || z > wing.loftDoor.z1 - pad) return false;
  }
  const blocks = [...FURNITURE_BLOCKS, ...(expanded ? UPGRADED_BLOCKS : OPEN_PLAN_BLOCKS)];
  return !blocks.some((b) => b.floor === floor && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
}
