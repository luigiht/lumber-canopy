import { FIELD } from './field';

/**
 * Visiting birds. Now and then (in daylight, while the player is outdoors) a bird lands near the
 * cabin and waits a while. Fed a seed, it flies off and comes back with a gift, then leaves; the next
 * one takes a good while to come. All times are in-game hours (one day is 10 real minutes at 1×).
 */
export const BIRDS = {
  /** Birds only come in daylight, between these hours. */
  dayFrom: 7,
  dayTo: 18,
  /** How long a bird waits to be fed before flying off. */
  stayHours: 3,
  /** Until the next bird, after one left unfed or after one was fed (random in the range). */
  afterMissed: [12, 20] as const,
  afterFed: [20, 32] as const,
};

/**
 * Where a bird can land, in tiles: `lift` is how high above the ground (a fence post's top), and
 * `stand` is where the player walks to feed it.
 */
export interface Perch {
  x: number;
  z: number;
  lift: number;
  stand: [number, number];
}

/** The garden field's fence posts on the cabin side (the fence model's posts, 1/2 tile tall). */
const fenceZ = FIELD.z - FIELD.halfZ + 1 / 32;
const fenceTop = 8 / 16;

export const BIRD_PERCHES: Perch[] = [
  { x: FIELD.x - FIELD.halfX + 1 / 32, z: fenceZ, lift: fenceTop, stand: [FIELD.x - FIELD.halfX - 0.2, fenceZ - 0.7] },
  { x: FIELD.x + 1 / 32, z: fenceZ, lift: fenceTop, stand: [FIELD.x, fenceZ - 0.7] },
  { x: FIELD.x + FIELD.halfX + 1 / 32, z: fenceZ, lift: fenceTop, stand: [FIELD.x + FIELD.halfX + 0.2, fenceZ - 0.7] },
  // On the grass in front of the cabin, by the path and beside the porch.
  { x: -3.4, z: 4.9, lift: 0, stand: [-3.0, 4.4] },
  { x: 2.7, z: 4.3, lift: 0, stand: [2.2, 4.0] },
  { x: -4.7, z: 2.4, lift: 0, stand: [-4.4, 3.0] },
];
