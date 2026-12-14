/**
 * The spire house's rooms, shown as a cutaway once it's rebuilt (see config/spireHouse.ts). Like the
 * cabin's interior it's its own little scene centred on the origin, in tiles, and the outdoors is
 * hidden while the player is in it. The plan follows the outside of the house, looking at its front:
 *
 *   Ground floor (stone): the garden hall in the left wing, the tower hall in the middle (a stair
 *   up its left side), the vestibule inside the porch's arched front door, and the library in the
 *   right wing, with the fireplace under the tall chimney.
 *   Upper floor (timber): the plant loft under the left wing's steep roof, the tower landing (a
 *   second stair up its right side), and the reading room in the right wing, its door out onto the
 *   balcony at the front.
 *   Tower gallery: the timber room at the top of the tower, windows all round.
 *
 * x runs from the left wing to the right wing, z from the back to the front (the door is at +z).
 */

export type HouseFloor = 0 | 1 | 2;
export type HouseRoom = 'gardenHall' | 'towerHall' | 'vestibule' | 'library' | 'plantLoft' | 'landing' | 'readingRoom' | 'balcony' | 'gallery';

export const HOUSE_ROOM_NAMES: Record<HouseRoom, string> = {
  gardenHall: 'Garden hall',
  towerHall: 'Tower hall',
  vestibule: 'Vestibule',
  library: 'Library',
  plantLoft: 'Plant loft',
  landing: 'Tower landing',
  readingRoom: 'Reading room',
  balcony: 'Balcony',
  gallery: 'Tower gallery',
};

/** Standing height of each floor, and the height of its walls. */
export const HOUSE_FLOOR_Y = [0.25, 3.25, 6.25] as const;
export const HOUSE_WALL_H = [3.0, 3.0, 2.6] as const;
export const HOUSE_WT = 0.25;
/** How close to a wall or a piece of furniture the player walks. */
const PAD = 0.3;

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
const rect = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({ minX, maxX, minZ, maxZ });

/** Each room's floor area, inside its walls. */
export const HOUSE_ROOMS: { id: HouseRoom; floor: HouseFloor; r: Rect }[] = [
  { id: 'gardenHall', floor: 0, r: rect(-8, -2, -3, 3) },
  { id: 'towerHall', floor: 0, r: rect(-2, 2, -3, 1) },
  { id: 'vestibule', floor: 0, r: rect(-1.5, 1.5, 1, 3.8) },
  { id: 'library', floor: 0, r: rect(2, 8, -3, 3) },
  { id: 'plantLoft', floor: 1, r: rect(-8, -2, -3, 3) },
  { id: 'landing', floor: 1, r: rect(-2, 2, -3, 1) },
  { id: 'readingRoom', floor: 1, r: rect(2, 8, -3, 3) },
  { id: 'balcony', floor: 1, r: rect(3.8, 7.6, 3.25, 4.4) },
  { id: 'gallery', floor: 2, r: rect(-2.4, 2.4, -3.4, 1.4) },
];

/** The room a point is in, on a floor. */
export function houseRoomAt(floor: HouseFloor, x: number, z: number) {
  return HOUSE_ROOMS.find((r) => r.floor === floor && x >= r.r.minX - 0.15 && x <= r.r.maxX + 0.15 && z >= r.r.minZ - 0.15 && z <= r.r.maxZ + 0.15) ?? null;
}

/**
 * A wall: a straight run on a floor, along x (`axis: 'x'`, at z = `at`) or along z (at x = `at`),
 * from `from` to `to`. `out` is the side it faces away from the rooms (+1 or -1 along the other
 * axis); for an inside wall between two rooms it's just which side counts as "out". Openings are
 * given in tiles along the wall: [centre, width, bottom, height], doors with `door`.
 */
export interface HouseWall {
  floor: HouseFloor;
  axis: 'x' | 'z';
  at: number;
  from: number;
  to: number;
  out: 1 | -1;
  /** Between two rooms: cut away only when it's between the camera and the player. */
  inner?: boolean;
  style: 'stone' | 'timber';
  openings: { c: number; w: number; bottom: number; h: number; door?: boolean; arch?: boolean }[];
}

const win = (c: number, w = 0.7, bottom = 1.0, h = 1.2, arch = true) => ({ c, w, bottom, h, arch });
const door = (c: number, w: number, h = 2.2, arch = false) => ({ c, w, bottom: 0, h, door: true, arch });

/** The house's doorways between rooms, as z ranges in the walls at x = ±2 (and the balcony door's x range). */
export const HOUSE_DOORS = {
  /** Ground floor: garden hall to tower hall (behind the stair), tower hall to library. */
  hallWest: { z0: -2.85, z1: -1.95 },
  hallEast: { z0: -1.3, z1: 0.0 },
  /** Upper floor: the landing's back corners, to the plant loft and the reading room. */
  landingWest: { z0: -2.85, z1: -2.05 },
  landingEast: { z0: -2.85, z1: -2.1 },
  balcony: { x0: 5.0, x1: 5.9 },
  front: { x0: -0.5, x1: 0.5 },
};
const D = HOUSE_DOORS;
const mid = (a: { z0: number; z1: number }) => (a.z0 + a.z1) / 2;

export const HOUSE_WALLS: HouseWall[] = [
  // Ground floor: stone.
  { floor: 0, axis: 'x', at: -3, from: -8 - HOUSE_WT, to: -2, out: -1, style: 'stone', openings: [win(-6.4), win(-3.8)] },
  { floor: 0, axis: 'z', at: -8, from: -3, to: 3, out: -1, style: 'stone', openings: [win(-1.4, 0.8), win(1.4, 0.8)] },
  { floor: 0, axis: 'x', at: 3, from: -8 - HOUSE_WT, to: -1.5 - HOUSE_WT, out: 1, style: 'stone', openings: [win(-6.8, 0.8), win(-5.0, 0.8), win(-3.3, 0.7, 1.2, 1.0)] },
  { floor: 0, axis: 'x', at: -3, from: -2, to: 2, out: -1, style: 'stone', openings: [win(0.3, 0.6, 1.3, 1.4)] },
  { floor: 0, axis: 'z', at: -1.5, from: 1, to: 3.8, out: -1, style: 'stone', openings: [] },
  { floor: 0, axis: 'z', at: 1.5, from: 1, to: 3.8, out: 1, style: 'stone', openings: [] },
  { floor: 0, axis: 'x', at: 3.8, from: -1.5 - HOUSE_WT, to: 1.5 + HOUSE_WT, out: 1, style: 'stone', openings: [door(0, D.front.x1 - D.front.x0, 2.3, true)] },
  { floor: 0, axis: 'x', at: -3, from: 2, to: 8 + HOUSE_WT, out: -1, style: 'stone', openings: [win(3.2, 0.7)] },
  { floor: 0, axis: 'z', at: 8, from: -3, to: 3, out: 1, style: 'stone', openings: [win(-1.0, 0.8), win(1.6, 0.8)] },
  { floor: 0, axis: 'x', at: 3, from: 1.5 + HOUSE_WT, to: 8 + HOUSE_WT, out: 1, style: 'stone', openings: [win(3.0, 0.8, 1.3, 1.0), win(4.8, 0.8, 1.3, 1.0), win(6.9, 0.7, 1.2, 1.0)] },
  { floor: 0, axis: 'z', at: -2, from: -3, to: 3, out: 1, inner: true, style: 'stone', openings: [door(mid(D.hallWest), D.hallWest.z1 - D.hallWest.z0, 2.3, true)] },
  { floor: 0, axis: 'z', at: 2, from: -3, to: 3, out: 1, inner: true, style: 'stone', openings: [door(mid(D.hallEast), D.hallEast.z1 - D.hallEast.z0, 2.3, true)] },
  // Upper floor: timber.
  { floor: 1, axis: 'x', at: -3, from: -8 - HOUSE_WT, to: -2, out: -1, style: 'timber', openings: [win(-5.0, 0.9, 1.0, 1.1, false)] },
  { floor: 1, axis: 'z', at: -8, from: -3, to: 3, out: -1, style: 'timber', openings: [win(0, 0.9, 1.0, 1.1, false)] },
  { floor: 1, axis: 'x', at: 3, from: -8 - HOUSE_WT, to: -2 + HOUSE_WT, out: 1, style: 'timber', openings: [win(-6.6, 0.9, 1.0, 1.1, false), win(-5.0, 0.9, 1.0, 1.1, false), win(-3.4, 0.9, 1.0, 1.1, false)] },
  { floor: 1, axis: 'z', at: -2, from: 1, to: 3, out: 1, style: 'timber', openings: [] },
  { floor: 1, axis: 'x', at: -3, from: -2, to: 2, out: -1, style: 'stone', openings: [win(0.3, 0.6, 1.0, 1.4)] },
  { floor: 1, axis: 'x', at: 1, from: -2 + HOUSE_WT, to: 2 - HOUSE_WT, out: 1, style: 'stone', openings: [win(-0.4, 0.5, 1.0, 1.2), win(0.8, 0.5, 1.2, 1.0)] },
  { floor: 1, axis: 'z', at: 2, from: 1, to: 3, out: -1, style: 'timber', openings: [] },
  { floor: 1, axis: 'x', at: -3, from: 2, to: 8 + HOUSE_WT, out: -1, style: 'timber', openings: [win(5.4, 0.9, 1.0, 1.1, false)] },
  { floor: 1, axis: 'z', at: 8, from: -3, to: 3, out: 1, style: 'timber', openings: [win(-1.6, 0.9, 1.0, 1.1, false), win(1.4, 0.9, 1.0, 1.1, false)] },
  {
    floor: 1,
    axis: 'x',
    at: 3,
    from: 2 - HOUSE_WT,
    to: 8 + HOUSE_WT,
    out: 1,
    style: 'timber',
    openings: [win(2.9, 0.9, 1.0, 1.1, false), door((D.balcony.x0 + D.balcony.x1) / 2, D.balcony.x1 - D.balcony.x0, 2.1), win(7.0, 0.8, 1.0, 1.1, false)],
  },
  { floor: 1, axis: 'z', at: -2, from: -3, to: 1, out: 1, inner: true, style: 'stone', openings: [door(mid(D.landingWest), D.landingWest.z1 - D.landingWest.z0, 2.1)] },
  { floor: 1, axis: 'z', at: 2, from: -3, to: 1, out: 1, inner: true, style: 'stone', openings: [door(mid(D.landingEast), D.landingEast.z1 - D.landingEast.z0, 2.1)] },
  // The tower gallery: windows all round.
  { floor: 2, axis: 'x', at: -3.4, from: -2.4 - HOUSE_WT, to: 2.4 + HOUSE_WT, out: -1, style: 'timber', openings: [-1.5, 0, 1.5].map((c) => win(c, 0.6, 0.9, 0.9, false)) },
  { floor: 2, axis: 'x', at: 1.4, from: -2.4 - HOUSE_WT, to: 2.4 + HOUSE_WT, out: 1, style: 'timber', openings: [-1.5, 0, 1.5].map((c) => win(c, 0.6, 0.9, 0.9, false)) },
  { floor: 2, axis: 'z', at: -2.4, from: -3.4, to: 1.4, out: -1, style: 'timber', openings: [-2.4, -1.0, 0.4].map((c) => win(c, 0.6, 0.9, 0.9, false)) },
  { floor: 2, axis: 'z', at: 2.4, from: -3.4, to: 1.4, out: 1, style: 'timber', openings: [-2.4, -1.0, 0.4].map((c) => win(c, 0.6, 0.9, 0.9, false)) },
];

/**
 * The stairs: up the tower's left side from the ground floor to the landing, and up its right side
 * from the landing to the gallery. Each rises toward the back (-z), from `bottomZ` to `topZ`; the
 * floor above is open over it.
 */
export const HOUSE_STAIRS = [
  // In line with the vestibule's left wall, so its foot opens onto the vestibule, not the wall's end.
  { from: 0 as HouseFloor, x0: -1.5, x1: -0.75, bottomZ: 0.8, topZ: -1.8, steps: 12, bottom: { x: -1.125, z: 1.3 }, top: { x: -1.125, z: -2.4 } },
  { from: 1 as HouseFloor, x0: 1.15, x1: 2 - HOUSE_WT / 2, bottomZ: 0.6, topZ: -2.0, steps: 12, bottom: { x: 0.7, z: 0.6 }, top: { x: 1.575, z: -2.65 } },
];

/** The strip between the inside wall and the stair up from the tower hall: floor upstairs, kept clear of. */
const STAIR_GAP = rect(-2, HOUSE_STAIRS[0].x0, HOUSE_STAIRS[0].topZ, 1);

/** The masonry either side of the vestibule: the gap between the inside wall at x = ±2 and the vestibule's wall. */
export const HOUSE_PIERS: Rect[] = [rect(-2 + HOUSE_WT / 2, -1.5 - HOUSE_WT, 1, 3), rect(1.5 + HOUSE_WT, 2 - HOUSE_WT / 2, 1, 3)];

/** Furniture placements (shared with world/houseInterior.ts) and what each blocks underfoot. */
export const HOUSE_FURNITURE = {
  /** Garden hall: a long plant bench under the back windows, a stepped stand on the left wall, a round table, a garden lantern in the front corner. */
  hallBench: { x: -5.6, z: -3 + 5 / 16, length: 4.0 },
  hallStand: { x: -8 + 9 / 32, z: 0.1 },
  hallTable: { x: -5.0, z: 0.6, top: 12 / 16 },
  hallLamp: { x: -7.55, z: 2.55 },
  /** Tower hall: a side table by the library doorway, a standing lamp in the back corner. */
  towerTable: { x: 1.55, z: 0.55, top: 12 / 16 },
  towerLamp: { x: 1.6, z: -2.6 },
  /** Library: the fireplace under the chimney, a sofa facing it, bookshelves on the right wall. */
  fire: { x: 5.6, z: -3 + 8 / 16 },
  sofa: { x: 5.6, z: -0.3 },
  coffee: { x: 5.6, z: -1.55 },
  /** Between the right wall's windows (at z -1.0 and 1.6): one by the back corner, one between the two. */
  shelves: [-2.3, 0.3].map((z) => ({ x: 8 - 7 / 32, z })),
  lowShelf: { x: 3.9, z: 3 - 7 / 32, length: 2 },
  sideTable: { x: 3.55, z: -0.3, top: 12 / 16 },
  armchair: { x: 7.0, z: 2.0 },
  /** Plant loft: tiered benches on the back and left walls, a reading chair by the front windows. */
  loftBack: { x: -5.1, z: -3 + 5 / 16, length: 4.6 },
  loftLeft: { x: -8 + 5 / 16, z: 0.4, length: 3.0 },
  loftChair: { x: -3.2, z: 1.6 },
  /** Reading room: a desk under the back window, a bookshelf, a sideboard, two armchairs facing a little table. */
  desk: { x: 5.4, z: -2.55 },
  /** Between the right wall's back window (at z -1.6) and the sideboard. */
  readShelf: { x: 8 - 7 / 32, z: -0.3 },
  readBoard: { x: 8 - 9 / 32, z: 1.2, width: 1.5 },
  readTable: { x: 3.9, z: -0.2, top: 12 / 16 },
  /** Side by side on the rug's right edge, either side of the table's line, each turned to face it. */
  readChairs: [-0.7, 0.5].map((z) => ({ x: 5.15, z, face: Math.atan2(3.9 - 5.15, -0.2 - z) })),
  /** Gallery: a round table and a chair to sit and look out. */
  galleryTable: { x: -0.6, z: -1.2, top: 12 / 16 },
  galleryChair: { x: -1.5, z: -0.3 },
};
const F = HOUSE_FURNITURE;

const around = (x: number, z: number, hx: number, hz: number) => rect(x - hx, x + hx, z - hz, z + hz);
/** Furniture footprints per floor (the player walks round them). */
export const HOUSE_BLOCKS: (Rect & { floor: HouseFloor })[] = [
  { floor: 0, ...rect(F.hallBench.x - F.hallBench.length / 2, F.hallBench.x + F.hallBench.length / 2, -3, -2.3) },
  { floor: 0, ...rect(-8, -7.35, F.hallStand.z - 0.95, F.hallStand.z + 0.95) },
  { floor: 0, ...around(F.hallTable.x, F.hallTable.z, 0.35, 0.35) },
  { floor: 0, ...around(F.hallLamp.x, F.hallLamp.z, 0.25, 0.25) },
  { floor: 0, ...around(F.towerTable.x, F.towerTable.z, 0.3, 0.3) },
  { floor: 0, ...STAIR_GAP },
  { floor: 1, ...STAIR_GAP },
  { floor: 0, ...around(F.towerLamp.x, F.towerLamp.z, 0.25, 0.25) },
  { floor: 0, ...rect(F.fire.x - 0.95, F.fire.x + 0.95, -3, -2.2) },
  { floor: 0, ...around(F.sofa.x, F.sofa.z, 1.0, 0.45) },
  { floor: 0, ...around(F.coffee.x, F.coffee.z, 0.55, 0.3) },
  ...F.shelves.map((s) => ({ floor: 0 as HouseFloor, ...rect(7.45, 8, s.z - 0.7, s.z + 0.7) })),
  { floor: 0, ...rect(F.lowShelf.x - 1, F.lowShelf.x + 1, 2.45, 3) },
  { floor: 0, ...around(F.sideTable.x, F.sideTable.z, 0.3, 0.3) },
  { floor: 0, ...around(F.armchair.x, F.armchair.z, 0.45, 0.45) },
  { floor: 1, ...rect(F.loftBack.x - F.loftBack.length / 2, F.loftBack.x + F.loftBack.length / 2, -3, -2.3) },
  { floor: 1, ...rect(-8, -7.3, F.loftLeft.z - F.loftLeft.length / 2, F.loftLeft.z + F.loftLeft.length / 2) },
  { floor: 1, ...around(F.loftChair.x, F.loftChair.z, 0.45, 0.45) },
  { floor: 1, ...rect(F.desk.x - 0.75, F.desk.x + 0.75, -3, -1.6) },
  { floor: 1, ...rect(7.45, 8, F.readShelf.z - 0.7, F.readShelf.z + 0.7) },
  { floor: 1, ...rect(7.4, 8, F.readBoard.z - F.readBoard.width / 2, F.readBoard.z + F.readBoard.width / 2) },
  ...F.readChairs.map((c) => ({ floor: 1 as HouseFloor, ...around(c.x, c.z, 0.45, 0.45) })),
  { floor: 1, ...around(F.readTable.x, F.readTable.z, 0.3, 0.3) },
  { floor: 2, ...around(F.galleryTable.x, F.galleryTable.z, 0.35, 0.35) },
  { floor: 2, ...around(F.galleryChair.x, F.galleryChair.z, 0.45, 0.45) },
];

/** Is (x, z) open floor on this level of the house (in a room or a doorway, off the furniture and stairs)? */
export function houseWalkable(floor: HouseFloor, x: number, z: number) {
  const inRoom = HOUSE_ROOMS.some((r) => r.floor === floor && x > r.r.minX + PAD && x < r.r.maxX - PAD && z > r.r.minZ + PAD && z < r.r.maxZ - PAD);
  const zDoor = (at: number, d: { z0: number; z1: number }) => Math.abs(x - at) < 0.6 && z > d.z0 + 0.12 && z < d.z1 - 0.12;
  const inDoor =
    floor === 0
      ? zDoor(-2, D.hallWest) || zDoor(2, D.hallEast) || (Math.abs(z - 1) < 0.6 && Math.abs(x) < 1.5 - PAD)
      : floor === 1
        ? zDoor(-2, D.landingWest) || zDoor(2, D.landingEast) || (Math.abs(z - 3.1) < 0.5 && x > D.balcony.x0 + 0.12 && x < D.balcony.x1 - 0.12)
        : false;
  if (!inRoom && !inDoor) return false;
  for (const s of HOUSE_STAIRS) {
    const band = x > s.x0 - 0.1 && x < s.x1 + 0.1 && z > s.topZ - 0.05 && z < s.bottomZ + 0.1;
    // The stair itself, from the floor it rises from; the open well over it, on the floor above.
    if (band && (floor === s.from || floor === s.from + 1)) return false;
  }
  return !HOUSE_BLOCKS.some((b) => b.floor === floor && x > b.minX - 0.1 && x < b.maxX + 0.1 && z > b.minZ - 0.1 && z < b.maxZ + 0.1);
}

/** A plant spot: where the pot stands (`y` is the surface it's on) and where the player stands to use it. */
export interface HouseSlot {
  room: HouseRoom;
  floor: HouseFloor;
  x: number;
  y: number;
  z: number;
  spot: [number, number];
  /**
   * Hangs in a wooden planter on the outside of a railing, as on the cabin's porch, turned this much
   * (0 hangs it out toward +z). `x`, `y`, `z` are then the planter's pivot.
   */
  hang?: number;
}

const G = HOUSE_FLOOR_Y[0];
const L = HOUSE_FLOOR_Y[1];
const T = HOUSE_FLOOR_Y[2];
/**
 * A planter hung on a balcony railing (world/houseInterior.ts puts the railings two voxels deep just
 * inside the floor's edge, 15 voxels high). The planter's hooks rest on the railing's top, 7 voxels
 * above the planter's base; its pivot is 5 voxels out from the railing's inner face, which is two
 * voxels in from the floor's edge (as with CABIN_RAIL_PLANTER on the porch).
 */
const RAIL_PLANTER_Y = (15 - 7) / 16;
const railPlanterOut = (edge: number) => (Math.round(edge * 16) - 2 + 5) / 16;
const BALCONY = HOUSE_ROOMS.find((r) => r.id === 'balcony')!.r;

/** The stepped stand's two tops (as in the cabin's), in tiles. */
export const HOUSE_STAND = { low: 8 / 16, high: 16 / 16 };
const BENCH = 12 / 16;

/**
 * Every plant spot in the house. Index order is saved, so new spots only ever go on the end.
 */
export const HOUSE_SLOTS: HouseSlot[] = [
  // Garden hall: four along the bench, the stand's two steps, the round table.
  ...[-7.2, -6.15, -5.1, -4.05].map((x): HouseSlot => ({ room: 'gardenHall', floor: 0, x, y: G + BENCH, z: -2.7, spot: [x, -1.95] })),
  { room: 'gardenHall', floor: 0, x: -7.72, y: G + HOUSE_STAND.low, z: F.hallStand.z + 0.5, spot: [-6.95, F.hallStand.z + 0.5] },
  { room: 'gardenHall', floor: 0, x: -7.72, y: G + HOUSE_STAND.high, z: F.hallStand.z - 0.45, spot: [-6.95, F.hallStand.z - 0.45] },
  { room: 'gardenHall', floor: 0, x: F.hallTable.x, y: G + F.hallTable.top, z: F.hallTable.z, spot: [F.hallTable.x + 0.75, F.hallTable.z + 0.3] },
  // Tower hall: the side table by the library doorway.
  { room: 'towerHall', floor: 0, x: F.towerTable.x, y: G + F.towerTable.top, z: F.towerTable.z, spot: [0.9, 0.3] },
  // Vestibule: either side of the front door.
  { room: 'vestibule', floor: 0, x: -1.12, y: G, z: 3.45, spot: [-0.6, 3.1] },
  { room: 'vestibule', floor: 0, x: 1.12, y: G, z: 3.45, spot: [0.6, 3.1] },
  // Library: on the low shelf under the front window, the table by the sofa, and the two corners.
  { room: 'library', floor: 0, x: F.lowShelf.x - 0.5, y: G + 18 / 16, z: 2.78, spot: [F.lowShelf.x - 0.5, 2.05] },
  { room: 'library', floor: 0, x: F.lowShelf.x + 0.5, y: G + 18 / 16, z: 2.78, spot: [F.lowShelf.x + 0.5, 2.05] },
  { room: 'library', floor: 0, x: F.sideTable.x, y: G + F.sideTable.top, z: F.sideTable.z, spot: [F.sideTable.x - 0.7, F.sideTable.z + 0.2] },
  { room: 'library', floor: 0, x: 2.45, y: G, z: -2.55, spot: [2.95, -2.0] },
  { room: 'library', floor: 0, x: 7.55, y: G, z: 2.6, spot: [6.9, 2.75] },
  // Plant loft: three on the back bench, two on the left bench, one by the chair.
  ...[-6.6, -5.1, -3.6].map((x): HouseSlot => ({ room: 'plantLoft', floor: 1, x, y: L + BENCH, z: -2.7, spot: [x, -1.95] })),
  ...[-0.3, 1.1].map((z): HouseSlot => ({ room: 'plantLoft', floor: 1, x: -7.7, y: L + BENCH, z, spot: [-6.95, z] })),
  { room: 'plantLoft', floor: 1, x: -2.45, y: L, z: 2.55, spot: [-3.0, 2.4] },
  // The tower landing: beside the stair up to the gallery.
  { room: 'landing', floor: 1, x: -0.3, y: L, z: 0.6, spot: [0.3, 0.35] },
  // Reading room: the desk, the sideboard, the table between the chairs, a corner.
  { room: 'readingRoom', floor: 1, x: F.desk.x + 0.55, y: L + 12 / 16, z: -2.75, spot: [F.desk.x + 0.55, -1.25] },
  { room: 'readingRoom', floor: 1, x: 7.72, y: L + 12 / 16, z: F.readBoard.z, spot: [6.95, F.readBoard.z] },
  { room: 'readingRoom', floor: 1, x: F.readTable.x, y: L + F.readTable.top, z: F.readTable.z, spot: [F.readTable.x - 0.7, F.readTable.z - 0.4] },
  { room: 'readingRoom', floor: 1, x: 2.45, y: L, z: -2.55, spot: [2.95, -2.0] },
  // The balcony: planters hanging on the outside of the railing, two on the front and one on the right.
  { room: 'balcony', floor: 1, x: 4.2, y: L + RAIL_PLANTER_Y, z: railPlanterOut(BALCONY.maxZ), hang: 0, spot: [4.8, 3.8] },
  { room: 'balcony', floor: 1, x: 7.25, y: L + RAIL_PLANTER_Y, z: railPlanterOut(BALCONY.maxZ), hang: 0, spot: [6.6, 3.8] },
  { room: 'balcony', floor: 1, x: railPlanterOut(BALCONY.maxX), y: L + RAIL_PLANTER_Y, z: 3.65, hang: Math.PI / 2, spot: [6.9, 3.65] },
  // Tower gallery: the corners and the round table.
  { room: 'gallery', floor: 2, x: -2.1, y: T, z: -3.1, spot: [-1.6, -2.6] },
  { room: 'gallery', floor: 2, x: -2.1, y: T, z: 1.1, spot: [-1.6, 0.6] },
  { room: 'gallery', floor: 2, x: 0.6, y: T, z: 1.1, spot: [0.6, 0.5] },
  { room: 'gallery', floor: 2, x: 0.2, y: T, z: -3.1, spot: [0.2, -2.5] },
  { room: 'gallery', floor: 2, x: F.galleryTable.x, y: T + F.galleryTable.top, z: F.galleryTable.z, spot: [F.galleryTable.x + 0.6, F.galleryTable.z - 0.6] },
];

/** Where the player stands inside the front door, coming in or going out. */
export const HOUSE_DOOR_SPOT = { x: 0, z: 3.3 };
