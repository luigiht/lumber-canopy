import { PALETTE as P } from '../palette';
import { VoxelModel, type Paint } from '../VoxelModel';
import { hash3 } from '../rng';
import type { GreenhouseStageId } from '@/config/greenhouse';

/**
 * The greenhouse: a stone footing, a timber base with a plank floor, a copper frame, glass walls and
 * a glazed gable roof with two vents, double doors in the east end, and benches and shelves inside.
 * It's split into parts by build stage, by where they are (so the roof and the walls facing the
 * camera can hide while the player is inside) and by material.
 *
 * Building coordinates are in voxels: x runs west to east (0..W-1), z north to south (0..D-1), with
 * the door in the middle of the east wall. The model's grid has a margin around that for the plot
 * stakes and the open doors.
 */

/** Footprint in voxels. Keep in step with GREENHOUSE.halfX/halfZ (config/greenhouse.ts). */
const W = 46;
const D = 34;
const OX = 3;
const OZ = 3;
const SX = OX + W + 8;
const SZ = OZ + D + 3;
const SY = 46;
const PIVOT = { x: OX + W / 2, y: 0, z: OZ + D / 2 };

/** Knee walls end here (the sill cap); glass and posts stand on it. */
const SILL = 9;
/** Top of the wall posts; the eave beam sits on them. */
const EAVE = 26;
/** Bottom of the roof at the eaves; it rises one voxel every two towards the ridge. */
const ROOF0 = 28;
/** Doorway in the east wall. */
const DOOR0 = 11;
const DOOR1 = 22;
/** Posts along the long walls, and the rafters above them (each two voxels wide). */
const POSTS = [0, 11, 22, 33, 44];
const isPost = (x: number) => POSTS.some((p) => x === p || x === p + 1);
/** Roof height (lower face) above z. */
const roofY = (z: number) => ROOF0 + Math.floor(Math.min(z, D - 1 - z) / 2);
const RIDGE = roofY(D / 2);
/** Vent openings on the south slope: [x0, x1], between rafters. */
const VENTS: [number, number][] = [
  [13, 21],
  [24, 32],
];
const VENT_Z0 = 19;
const VENT_Z1 = 26;
const inVent = (x: number, z: number) => z >= VENT_Z0 && z <= VENT_Z1 && VENTS.some(([a, b]) => x >= a && x <= b);

/** Where a part is: always shown, or hidden with the roof or a wall while the player is inside. */
export type GreenhouseZone = 'base' | 'roof' | 'north' | 'south' | 'east' | 'west';
/**
 * `solid`: timber and stone out in the weather. `inner`: under the glass (no snow, rain or season
 * colours). `copper`: the frame, which weathers. `glass`: the panes. `snow`: what lies on the roof.
 */
export type GreenhouseMat = 'solid' | 'inner' | 'copper' | 'glass' | 'snow';

export interface GreenhousePart {
  stage: GreenhouseStageId;
  zone: GreenhouseZone;
  mat: GreenhouseMat;
  model: VoxelModel;
}

const STONE = [P.stoneLight, P.stone, P.stone, P.stoneDark];
const stone: Paint = (x, y, z) => STONE[Math.floor(hash3(Math.floor((x + z) / 4), y, 7) * STONE.length)];
const boards: Paint = (_x, y) => (y % 3 === 1 ? P.walnut : P.honey);
const planks: Paint = (x, _y, z) => (z % 4 === 0 ? P.walnut : hash3(Math.floor(x / 9), 3, Math.floor(z / 4)) < 0.4 ? P.honeyLight : P.honey);
const copper: Paint = (x, y, z) => (hash3(x, y, z) < 0.18 ? P.copperLight : hash3(x, z, y) < 0.14 ? P.copperDark : P.copper);

export function greenhouse(): GreenhousePart[] {
  const parts = new Map<string, GreenhousePart>();
  const part = (stage: GreenhouseStageId, zone: GreenhouseZone, mat: GreenhouseMat) => {
    const key = `${stage}|${zone}|${mat}`;
    let p = parts.get(key);
    if (!p) {
      p = { stage, zone, mat, model: new VoxelModel(SX, SY, SZ, PIVOT) };
      parts.set(key, p);
    }
    return p.model;
  };
  /** A box in building coordinates. */
  const box = (m: VoxelModel, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, paint: Paint) =>
    m.box(x0 + OX, y0, z0 + OZ, x1 + OX, y1, z1 + OZ, paint);
  const set = (m: VoxelModel, x: number, y: number, z: number, paint: Paint) => box(m, x, y, z, x, y, z, paint);

  // ---- 1. The plot: stakes at the corners and string between them (taken down once the footing is in).
  {
    const m = part('clear', 'base', 'solid');
    const corners: [number, number][] = [[-1, -1], [W + 1, -1], [W + 1, D + 1], [-1, D + 1]];
    for (const [x, z] of corners) box(m, x - 1, 0, z - 1, x, 9, z, P.honey);
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i];
      const [bx, bz] = corners[(i + 1) % 4];
      box(m, Math.min(ax, bx), 7, Math.min(az, bz), Math.max(ax, bx), 7, Math.max(az, bz), P.string);
    }
  }

  // ---- 2. Stone footing: a low wall all round, flat across the doorway.
  {
    const m = part('footing', 'base', 'solid');
    box(m, 0, 0, 0, W - 1, 1, 2, stone);
    box(m, 0, 0, D - 3, W - 1, 1, D - 1, stone);
    box(m, 0, 0, 3, 2, 1, D - 4, stone);
    box(m, W - 3, 0, 3, W - 1, 1, DOOR0 - 1, stone);
    box(m, W - 3, 0, DOOR1 + 1, W - 1, 1, D - 4, stone);
    box(m, W - 3, 0, DOOR0, W - 1, 0, DOOR1, P.stoneLight);
  }

  // ---- 3. Timber base: plank floor, boarded knee walls and a sill.
  {
    box(part('base', 'base', 'inner'), 3, 0, 3, W - 4, 0, D - 4, planks);
    const m = part('base', 'base', 'solid');
    const wall = (x0: number, z0: number, x1: number, z1: number) => box(m, x0, 2, z0, x1, SILL - 1, z1, boards);
    wall(0, 0, W - 1, 1);
    wall(0, D - 2, W - 1, D - 1);
    wall(0, 2, 1, D - 3);
    wall(W - 2, 2, W - 1, DOOR0 - 1);
    wall(W - 2, DOOR1 + 1, W - 1, D - 3);
    // Sill cap, a voxel proud of the boards inside.
    box(m, 0, SILL, 0, W - 1, SILL, 2, P.honeyLight);
    box(m, 0, SILL, D - 3, W - 1, SILL, D - 1, P.honeyLight);
    box(m, 0, SILL, 3, 2, SILL, D - 4, P.honeyLight);
    box(m, W - 3, SILL, 3, W - 1, SILL, DOOR0 - 1, P.honeyLight);
    box(m, W - 3, SILL, DOOR1 + 1, W - 1, SILL, D - 4, P.honeyLight);
    // Corner posts and the door jambs.
    for (const [x, z] of [[0, 0], [W - 2, 0], [0, D - 2], [W - 2, D - 2]]) box(m, x, 2, z, x + 1, SILL, z + 1, P.walnutDark);
    for (const z of [DOOR0 - 2, DOOR1 + 1]) box(m, W - 2, 1, z, W - 1, SILL, z + 1, P.walnutDark);
  }

  // ---- 4. Copper frame: posts, eave beams, rafters and the ridge.
  {
    // The four corner posts always show; everything else hides with its wall or the roof.
    const corners = part('frame', 'base', 'copper');
    for (const [x, z] of [[0, 0], [W - 2, 0], [0, D - 2], [W - 2, D - 2]]) box(corners, x, SILL + 1, z, x + 1, EAVE + 1, z + 1, copper);
    const north = part('frame', 'north', 'copper');
    const south = part('frame', 'south', 'copper');
    for (const x of POSTS.slice(1, -1)) {
      box(north, x, SILL + 1, 0, x + 1, EAVE - 1, 1, copper);
      box(south, x, SILL + 1, D - 2, x + 1, EAVE - 1, D - 1, copper);
    }
    box(north, 2, EAVE, 0, W - 3, EAVE + 1, 1, copper);
    box(south, 2, EAVE, D - 2, W - 3, EAVE + 1, D - 1, copper);
    for (const [zone, x] of [['west', 0], ['east', W - 2]] as const) {
      const m = part('frame', zone, 'copper');
      for (const z of [DOOR0 - 2, DOOR1 + 1]) box(m, x, SILL + 1, z, x + 1, EAVE - 1, z + 1, copper);
      box(m, x, EAVE, 2, x + 1, EAVE + 1, D - 3, copper);
      // Gable rafters, and a king post up to the ridge.
      for (let z = 0; z < D; z++) box(m, x, roofY(z), z, x + 1, roofY(z) + 1, z, copper);
      box(m, x, EAVE + 2, D / 2 - 1, x + 1, RIDGE - 1, D / 2, copper);
    }
    const roof = part('frame', 'roof', 'copper');
    for (const x of POSTS.slice(1, -1)) for (let z = 0; z < D; z++) box(roof, x, roofY(z), z, x + 1, roofY(z) + 1, z, copper);
    box(roof, 0, RIDGE + 1, D / 2 - 1, W - 1, RIDGE + 2, D / 2, copper);
  }

  // ---- 5. Glass: the walls between the posts, the gables and the roof (the vent openings stay open).
  {
    const north = part('glazing', 'north', 'glass');
    const south = part('glazing', 'south', 'glass');
    for (let x = 2; x <= W - 3; x++) {
      if (isPost(x)) continue;
      box(north, x, SILL + 1, 0, x, EAVE - 1, 0, P.glassPane);
      box(south, x, SILL + 1, D - 1, x, EAVE - 1, D - 1, P.glassPane);
    }
    for (const [zone, x] of [['west', 0], ['east', W - 1]] as const) {
      const m = part('glazing', zone, 'glass');
      box(m, x, SILL + 1, 2, x, EAVE - 1, DOOR0 - 3, P.glassPane);
      box(m, x, SILL + 1, DOOR1 + 3, x, EAVE - 1, D - 3, P.glassPane);
      if (zone === 'west') box(m, x, SILL + 1, DOOR0, x, EAVE - 1, DOOR1, P.glassPane);
      for (let z = 2; z <= D - 3; z++) {
        if (z === D / 2 - 1 || z === D / 2) continue;
        if (roofY(z) - 1 >= EAVE + 2) box(m, x, EAVE + 2, z, x, roofY(z) - 1, z, P.glassPane);
      }
    }
    const roof = part('glazing', 'roof', 'glass');
    const snow = part('glazing', 'roof', 'snow');
    for (let z = 0; z < D; z++) {
      const ridge = z === D / 2 - 1 || z === D / 2;
      for (let x = 0; x < W; x++) {
        const framed = isPost(x);
        if (!framed && !ridge && !inVent(x, z)) set(roof, x, roofY(z), z, P.glassPane);
        // Snow lies on the panes and the rafters, a little ragged along the eaves; the open vents stay clear.
        if (inVent(x, z) || ((z < 2 || z > D - 3) && hash3(x, 5, z) < 0.35)) continue;
        set(snow, x, ridge ? RIDGE + 3 : roofY(z) + (framed ? 2 : 1), z, P.snow);
        if (!framed && !ridge && hash3(x, 9, z) < 0.3) set(snow, x, roofY(z) + 2, z, P.snow);
      }
    }
  }

  // ---- 6. Roof vents propped open, and glazed double doors standing open.
  {
    const frame = part('vents', 'roof', 'copper');
    const pane = part('vents', 'roof', 'glass');
    for (const [x0, x1] of VENTS) {
      for (let z = VENT_Z0; z <= VENT_Z1; z++) {
        // Hinged at the ridge end and lifted at the eave end: flatter than the roof.
        const y = RIDGE - Math.floor((z - VENT_Z0) / 4);
        for (let x = x0; x <= x1; x++) {
          const rim = x === x0 || x === x1 || z === VENT_Z0 || z === VENT_Z1;
          set(rim ? frame : pane, x, y, z, rim ? copper : P.glassPane);
        }
      }
      // The stay holding it open.
      const mid = Math.floor((x0 + x1) / 2);
      box(frame, mid, roofY(VENT_Z1) + 1, VENT_Z1, mid, RIDGE - 2, VENT_Z1, copper);
    }
    const doorFrame = part('vents', 'east', 'copper');
    const doorPane = part('vents', 'east', 'glass');
    for (const z of [DOOR0 - 1, DOOR1 + 1])
      for (let y = 1; y <= EAVE - 2; y++)
        for (let x = W; x <= W + 5; x++) {
          const rim = x === W || x === W + 5 || y === 1 || y === EAVE - 2 || y === 12;
          set(rim ? doorFrame : doorPane, x, y, z, rim ? copper : P.glassPane);
        }
  }

  // ---- 7. Inside: a bench along each long wall, tiered shelves at the west end, a hanging rail.
  {
    const m = part('benches', 'base', 'inner');
    for (const z0 of [3, D - 10]) {
      const z1 = z0 + 6;
      box(m, 4, 10, z0, 39, 11, z1, (x) => (x % 6 === 5 ? P.walnut : P.honey));
      for (const x of [4, 21, 38]) for (const z of [z0, z1 - 1]) box(m, x, 1, z, x + 1, 9, z + 1, P.walnutDark);
      box(m, 5, 4, z0 + 1, 38, 4, z1 - 1, P.walnut);
      // Under the bench: a soil sack and spare pots.
      box(m, 8, 5, z0 + 1, 13, 8, z1 - 1, P.dirtLight);
      box(m, 9, 9, z0 + 2, 12, 9, z1 - 2, P.dirtDark);
      for (const x of [26, 31]) {
        box(m, x, 5, z0 + 2, x + 2, 6, z0 + 4, P.terracotta);
        box(m, x, 7, z0 + 2, x + 2, 7, z0 + 4, P.terracottaLight);
      }
    }
    // On the benches, between the pots: a seed tray and a watering can at the back, a glass cloche in front.
    box(m, 23, 12, 4, 26, 12, 8, P.walnutDark);
    box(m, 24, 12, 5, 25, 12, 7, P.potSoil);
    for (const [x, z] of [[24, 5], [25, 6], [24, 7]]) set(m, x, 13, z, P.leafBright);
    box(m, 36, 12, 5, 38, 15, 7, P.stoneLight);
    box(m, 39, 14, 6, 40, 14, 6, P.stoneLight);
    set(m, 37, 16, 6, P.stoneDark);
    const cloche = part('benches', 'base', 'glass');
    box(cloche, 35, 12, D - 9, 38, 15, D - 6, P.glassPane);
    box(cloche, 36, 16, D - 8, 37, 16, D - 7, P.glassPane);
    set(m, 36, 12, D - 8, P.leafBright);
    set(m, 37, 12, D - 7, P.leafDeep);
    // Tiered shelves against the west wall, with seedlings in little pots.
    for (const z of [DOOR0, DOOR1]) box(m, 3, 1, z, 6, 20, z, P.walnutDark);
    for (const y of [7, 13, 19]) {
      box(m, 3, y, DOOR0, 6, y, DOOR1, P.honey);
      for (let z = DOOR0 + 2; z <= DOOR1 - 2; z += 3) {
        box(m, 4, y + 1, z, 5, y + 2, z + 1, hash3(y, 1, z) < 0.5 ? P.terracotta : P.terracottaLight);
        set(m, 4 + (z % 2), y + 3, z, hash3(z, 2, y) < 0.5 ? P.leafBright : P.leafDeep);
      }
    }
    // A copper rail under the ridge with two hanging baskets (it hides with the roof).
    const rail = part('benches', 'roof', 'inner');
    box(rail, 4, RIDGE - 3, D / 2 - 1, W - 5, RIDGE - 3, D / 2 - 1, P.copper);
    for (const x of [14, 30]) {
      box(rail, x, RIDGE - 8, D / 2 - 1, x, RIDGE - 4, D / 2 - 1, P.stoneDark);
      box(rail, x - 2, RIDGE - 11, D / 2 - 3, x + 2, RIDGE - 9, D / 2 + 1, P.terracotta);
      box(rail, x - 2, RIDGE - 8, D / 2 - 3, x + 2, RIDGE - 8, D / 2 + 1, P.leafBright);
      for (const [dx, dz, len] of [[-3, -1, 4], [3, 0, 5], [0, 2, 3], [-1, -4, 5]]) box(rail, x + dx, RIDGE - 8 - len, D / 2 - 1 + dz, x + dx, RIDGE - 8, D / 2 - 1 + dz, P.leafDeep);
    }
  }

  return [...parts.values()];
}

/** Sizes the world needs, in voxels from the building's west and north faces. */
export const GREENHOUSE_MODEL = {
  width: W,
  depth: D,
  /** Benches reach this far in from the long walls; the shelves this far from the west wall. */
  benchDepth: 10,
  shelfDepth: 7,
  wall: 3,
  doorFrom: DOOR0 - 1,
  doorTo: DOOR1 + 2,
  /** How far the open door leaves stand out from the east wall. */
  doorLeaf: 6,
  /** Height of the lamp hanging inside, in voxels. */
  lampY: 22,
};
