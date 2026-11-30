import { PALETTE as P } from './palette';

/**
 * Surface kinds for season-aware materials. The mesher writes one per face (attribute `aSurf`) from
 * the voxel's palette colour, and the season shader recolours each kind: grass yellows in autumn,
 * broadleaf canopies turn and fall, pines keep their green, and so on. Anything else (stone, wood,
 * dirt, roofs) only gets snow and rain.
 */
export const Surf = {
  None: 0,
  Grass: 1,
  Leaf: 2,
  Pine: 3,
  PineTip: 4,
  Shrub: 5,
  Flower: 6,
  /** Window glass inside the cabin: frost and raindrops. */
  Glass: 7,
} as const;

const BY_COLOR = new Map<number, number>([
  [P.grass, Surf.Grass],
  [P.grassLight, Surf.Grass],
  [P.grassDark, Surf.Grass],
  [P.leaf, Surf.Leaf],
  [P.leafLight, Surf.Leaf],
  [P.leafDark, Surf.Leaf],
  [P.pineDark, Surf.Pine],
  [P.pineMid, Surf.Pine],
  [P.pineLight, Surf.PineTip],
  [P.pineTip, Surf.PineTip],
  [P.bush, Surf.Shrub],
  [P.bushDark, Surf.Shrub],
  [P.flowerWhite, Surf.Flower],
  [P.flowerYellow, Surf.Flower],
  [P.flowerLilac, Surf.Flower],
  [P.flowerRed, Surf.Flower],
  [P.flowerPink, Surf.Flower],
]);

/** Surface kind for an outdoor voxel colour (terrain and scenery). */
export function surfaceClass(color: number) {
  return BY_COLOR.get(color) ?? Surf.None;
}

/** The broadleaf canopy colours, split into their own mesh so leaves can thin out and fall. */
export const CANOPY_COLORS = new Set<number>([P.leaf, P.leafLight, P.leafDark]);
