import { WORLD, roadCenterX } from './world';
import { FIELD } from './field';
import { GREENHOUSE } from './greenhouse';
import { LAKE_JETTIES, MARKET_STALLS, VALLEY_JETTY } from './lake';
import { GUEST_ROOM, INTERIOR_SLOTS, INTERIOR_SPOTS, ROOM_NAMES, slotLayout, type InteriorSlot } from './interior';
import { SPIRE_HOUSE, SPIRE_HOUSE_DOOR } from './spireHouse';
import { HOUSE_DOOR_SPOT, HOUSE_DOORS, HOUSE_ROOM_NAMES, HOUSE_SLOTS, HOUSE_STAIRS } from './houseInterior';

/**
 * Things the player can walk up to and use, plus the spots where finished plants are displayed.
 * Coordinates are in tiles (see config/world.ts). `spot` is where the player stands to use it and
 * `face` is the point they turn toward while working.
 */

export type StationKind =
  | 'fishing'
  | 'rocks'
  | 'compost'
  | 'potting'
  | 'workbench'
  | 'delivery'
  /** The cabin's front door (outside, once it's built). */
  | 'door'
  /** Inside: back out through the front door. */
  | 'exit'
  | 'stairsUp'
  | 'stairsDown'
  /** Inside: a spot for a plant. */
  | 'slot'
  /** Inside: the bed, to sleep until morning. */
  | 'bed'
  /** A broadleaf tree that now and then has seeds caught in its branches. */
  | 'tree'
  /** The garden field in front of the cabin. */
  | 'field'
  /** The greenhouse beside the garden field, once it's built. */
  | 'greenhouse'
  /** The valley's canoe jetty: paddle down the river to the lake (once the canoe is built). */
  | 'jetty'
  /** The lake: a jetty to board the canoe from, or to land at while paddling. */
  | 'berth'
  /** The lake: a market stall. */
  | 'market'
  /** Inside: a guest's thank-you gift on the guest bedroom's chest (see config/guests.ts). */
  | 'guestGift'
  /** The lake: the spire house's front steps (go in once it's rebuilt). */
  | 'spireDoor'
  /** In the spire house: back out through the front door. */
  | 'houseExit'
  /** In the spire house: a stair up or down (its id is `houseStairs:<from floor>:<to floor>`). */
  | 'houseStairs'
  /** In the spire house: a spot for a plant (`slot` indexes HOUSE_SLOTS). */
  | 'houseSlot';

export interface StationDef {
  id: string;
  kind: StationKind;
  name: string;
  /** One-line hint shown on the world marker. */
  hint: string;
  x: number;
  z: number;
  /** Quarter turns around Y for the model. */
  rot?: number;
  spot: [number, number];
  face: [number, number];
  /**
   * Inside the cabin or the spire house (interior coordinates) on this floor, or at the lake; in the
   * valley when absent.
   */
  area?: 'inside' | 'lake' | 'house';
  floor?: 0 | 1 | 2;
  /** For 'slot' stations: index into DECOR_SLOTS (for 'houseSlot', into HOUSE_SLOTS). */
  slot?: number;
  /** A plant spot in the wing: there (and usable) only once the cabin upgrade is done. */
  expansion?: true;
  /**
   * Where the scenery was laid out around this station before it moved (see world/props.ts). The
   * old site stays clear during layout so the forest's random arrangement doesn't shift; at the new
   * site, scenery overlapping the station is simply left out.
   */
  laidOutAt?: { x: number; z: number; spot: [number, number] };
}

/** Loose stone piles along the riverbanks. Index = rock node index in saves (keep the order, so saved piles stay matched). */
const ROCK_SPOTS: { x: number; z: number; spot: [number, number]; laidOutAt?: StationDef['laidOutAt'] }[] = [
  { x: 10.6, z: 5.2, spot: [11.3, 5.9] },
  { x: 6.0, z: 4.2, spot: [5.3, 4.9] },
  { x: 4.4, z: -5.6, spot: [3.7, -4.9] },
  { x: 4.6, z: 7.3, spot: [3.9, 8.0] },
  // Downstream on the cabin-side bank, at the bottom of the river.
  { x: 5.73, z: 11.0, spot: [5.03, 11.0], laidOutAt: { x: -7.0, z: 0.8, spot: [-6.3, 1.5] } },
];

/**
 * Broadleaf trees the player can pick seeds from: every broadleaf placed in the world. Index = seed
 * tree index in saves. The player stands a step from the trunk, on the side facing the clearing.
 */
const SEED_TREES = WORLD.placements
  .filter((p) => p.model === 'broadleaf')
  .map((p) => {
    const dx = WORLD.clearing.x - p.x;
    const dz = WORLD.clearing.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    return { x: p.x, z: p.z, spot: [p.x + (dx / d) * 0.8, p.z + (dz / d) * 0.8] as [number, number] };
  });

export const SEED_TREE_COUNT = SEED_TREES.length;

export const STATIONS: StationDef[] = [
  {
    id: 'fishing',
    kind: 'fishing',
    name: 'Fishing spot',
    hint: 'Fish floating debris from the river',
    x: 8.4,
    z: -0.35,
    spot: [8.4, -0.35],
    face: [8.4, 2.2],
  },
  ...ROCK_SPOTS.map(
    (r, i): StationDef => ({
      id: `rocks:${i}`,
      kind: 'rocks',
      name: 'Loose stones',
      hint: 'Stones the river left behind',
      x: r.x,
      z: r.z,
      spot: r.spot,
      face: [r.x, r.z],
      laidOutAt: r.laidOutAt,
    }),
  ),
  ...SEED_TREES.map(
    (t, i): StationDef => ({
      id: `tree:${i}`,
      kind: 'tree',
      name: 'Broadleaf tree',
      hint: 'Pick seeds caught in the branches',
      x: t.x,
      z: t.z,
      spot: t.spot,
      face: [t.x, t.z],
    }),
  ),
  {
    id: 'field',
    kind: 'field',
    name: 'Garden field',
    hint: 'Garden field',
    x: FIELD.x,
    z: FIELD.z,
    spot: FIELD.spot,
    face: [FIELD.x, FIELD.z],
  },
  {
    id: 'greenhouse',
    kind: 'greenhouse',
    name: 'Greenhouse',
    hint: 'Greenhouse',
    x: GREENHOUSE.x,
    z: GREENHOUSE.z,
    // In the aisle, facing the back bench.
    spot: GREENHOUSE.aisle,
    face: [GREENHOUSE.aisle[0], GREENHOUSE.z - 1],
  },
  {
    id: 'compost',
    kind: 'compost',
    name: 'Compost heap',
    hint: 'Scoop soil for your pots',
    x: -6.2,
    z: -2.6,
    spot: [-5.5, -1.9],
    face: [-6.2, -2.6],
  },
  {
    id: 'potting',
    kind: 'potting',
    name: 'Potting table',
    hint: 'Potting table',
    x: 3.5,
    z: 2.1,
    spot: [3.5, 3.0],
    face: [3.5, 2.1],
  },
  {
    id: 'workbench',
    kind: 'workbench',
    name: 'Workbench',
    hint: 'Workbench',
    x: 3.5,
    z: -1.7,
    spot: [3.5, -0.8],
    face: [3.5, -1.7],
  },
  {
    id: 'delivery',
    kind: 'delivery',
    name: 'Delivery box',
    hint: 'Sell or trade your plants',
    // On the verge by the road, beside where the path meets it.
    x: roadCenterX(1.9) - 1.75,
    z: 1.9,
    spot: [roadCenterX(1.2) - 2.1, 1.2],
    face: [roadCenterX(1.9) - 1.75, 1.9],
  },
];

export interface DecorSlot {
  x: number;
  z: number;
  /** On the porch deck: only usable once the cabin is finished. Every outdoor spot is on the porch. */
  porch?: boolean;
  /** Inside the cabin (x/z are then unused; see the interior slot). */
  interior?: InteriorSlot;
  /** In the wing the cabin upgrade adds: only exists once that's done (config/cabinUpgrade.ts). */
  expansion?: true;
}

/**
 * Where finished plants go: four planters hanging on the porch's front railing, two either side of
 * the steps, then inside. Index = save slot. (Saves from before the garden spots were removed are
 * migrated in game/save.ts.) Porch z is the planters' line, see CABIN_RAIL_PLANTER.
 */
export const DECOR_SLOTS: DecorSlot[] = [
  { x: -2.95, z: 3.19, porch: true },
  { x: -2.15, z: 3.19, porch: true },
  { x: -0.25, z: 3.19, porch: true },
  { x: 0.55, z: 3.19, porch: true },
  ...INTERIOR_SLOTS.map((s): DecorSlot => ({ x: s.x, z: s.z, interior: s, ...(s.expansion ? { expansion: true } : {}) })),
];

/**
 * The spots every finished cabin has (porch and the original rooms). Filling all of these is what
 * unlocks the cabin upgrade; the wing's spots come after them in the list and never count towards it.
 */
export const BASE_DECOR_COUNT = DECOR_SLOTS.filter((d) => !d.expansion).length;

/** The spots usable right now: the wing's only once the cabin upgrade is done. */
export const activeSlotIndices = (expanded: boolean) => DECOR_SLOTS.map((d, i) => (expanded || !d.expansion ? i : -1)).filter((i) => i >= 0);

/** Where a decor slot is, in words; `upgraded`: in the layout after the cabin upgrade. */
export const slotPlace = (i: number, upgraded = false) => {
  const s = DECOR_SLOTS[i];
  return s.interior ? ROOM_NAMES[slotLayout(s.interior, upgraded).room] : 'Porch';
};

/** Everything inside the cabin: the way out, the stairs and the plant spots. */
STATIONS.push(
  {
    id: 'door',
    kind: 'door',
    name: 'Cabin door',
    hint: 'Go inside',
    x: -1.2,
    z: 2.1,
    // At the foot of the porch steps, clear of the old stump.
    spot: [-1.6, 4.3],
    face: [-1.2, 2.0],
  },
  {
    id: 'exit',
    kind: 'exit',
    name: 'Front door',
    hint: 'Go outside',
    x: INTERIOR_SPOTS.door.x,
    z: 3.95,
    spot: [INTERIOR_SPOTS.door.x, INTERIOR_SPOTS.door.z],
    face: [INTERIOR_SPOTS.door.x, 4.2],
    area: 'inside',
    floor: 0,
  },
  {
    id: 'stairsUp',
    kind: 'stairsUp',
    name: 'Stairs',
    hint: 'Up to the bedroom',
    x: 4.35,
    z: 2.6,
    spot: [INTERIOR_SPOTS.stairsBottom.x, INTERIOR_SPOTS.stairsBottom.z],
    face: [4.35, 2.0],
    area: 'inside',
    floor: 0,
  },
  {
    id: 'stairsDown',
    kind: 'stairsDown',
    name: 'Stairs',
    hint: 'Down to the living room',
    x: 4.35,
    z: -0.3,
    spot: [INTERIOR_SPOTS.stairsTop.x, INTERIOR_SPOTS.stairsTop.z],
    face: [4.35, 0],
    area: 'inside',
    floor: 1,
  },
  {
    id: 'bed',
    kind: 'bed',
    name: 'Bed',
    hint: 'Sleep until morning',
    x: -2.2,
    z: -2.6,
    // Beside the bed, by the foot end, clear of the bedside table.
    spot: [-0.75, -2.4],
    face: [-2.2, -2.6],
    area: 'inside',
    floor: 1,
  },
  {
    // A guest's thank-you gift on the guest bedroom's chest (only while there's one waiting).
    id: 'guestGift',
    kind: 'guestGift',
    name: 'Thank-you gift',
    hint: 'A note and a gift',
    x: GUEST_ROOM.gift.x,
    z: GUEST_ROOM.gift.z,
    // Between the guest bed and the partition, in front of the chest.
    spot: [-5.85, -2.9],
    face: [GUEST_ROOM.gift.x, GUEST_ROOM.gift.z],
    area: 'inside',
    floor: 1,
    expansion: true,
  },
);

/** Porch plant spots: placed from the ground in front of the porch railing. */
STATIONS.push(
  ...DECOR_SLOTS.flatMap((d, i): StationDef[] =>
    d.interior
      ? []
      : [
          {
            id: `slot:${i}`,
            kind: 'slot',
            name: 'Porch plant spot',
            hint: 'Place a plant here',
            x: d.x,
            z: d.z,
            spot: [d.x, 4.0],
            face: [d.x, d.z],
            slot: i,
          },
        ],
  ),
);

/** Indoor plant spots. */
STATIONS.push(
  ...DECOR_SLOTS.flatMap((d, i): StationDef[] =>
    d.interior
      ? [
          {
            id: `slot:${i}`,
            kind: 'slot',
            ...interiorSlotPlace(d.interior, false),
            hint: 'Place a plant here',
            area: 'inside',
            floor: d.interior.floor,
            slot: i,
            ...(d.expansion ? { expansion: true } : {}),
          },
        ]
      : [],
  ),
);

/**
 * The canoe: the valley's jetty (paddle down to the lake once the canoe is built), and at the lake its
 * jetties and the market stalls. The player stands at a jetty's tip, by the moored canoe.
 */
const jettyTip = (j: typeof VALLEY_JETTY): [number, number] => [j.tip - Math.sign(j.tip - j.shore) * 0.25, j.z];
STATIONS.push(
  {
    id: VALLEY_JETTY.id,
    kind: 'jetty',
    name: VALLEY_JETTY.name,
    hint: 'Paddle down the river to the lake',
    x: (VALLEY_JETTY.shore + VALLEY_JETTY.tip) / 2,
    z: VALLEY_JETTY.z,
    spot: jettyTip(VALLEY_JETTY),
    face: [VALLEY_JETTY.tip + 1, VALLEY_JETTY.z],
  },
  ...LAKE_JETTIES.map(
    (j): StationDef => ({
      id: j.id,
      kind: 'berth',
      name: j.name,
      hint: 'Get in the canoe',
      x: (j.shore + j.tip) / 2,
      z: j.z,
      spot: jettyTip(j),
      face: [j.tip + Math.sign(j.tip - j.shore), j.z],
      area: 'lake',
    }),
  ),
  ...MARKET_STALLS.map(
    (m): StationDef => ({
      id: m.id,
      kind: 'market',
      name: m.name,
      hint: m.stall === 'plants' ? 'Plants and seeds' : 'Tools and goods',
      x: m.x,
      z: m.z,
      spot: [m.x - 1.45, m.z],
      face: [m.x, m.z],
      area: 'lake',
    }),
  ),
);

/** The spire house: its front steps at the lake, and inside, the way out, the stairs and the plant spots. */
STATIONS.push(
  {
    id: 'spireHouse:door',
    kind: 'spireDoor',
    name: 'Spire house',
    hint: 'Go inside',
    x: SPIRE_HOUSE_DOOR.x,
    z: SPIRE_HOUSE_DOOR.z,
    spot: [SPIRE_HOUSE.workSpot.x, SPIRE_HOUSE.workSpot.z],
    face: [SPIRE_HOUSE_DOOR.x, SPIRE_HOUSE_DOOR.z],
    area: 'lake',
  },
  {
    id: 'houseExit',
    kind: 'houseExit',
    name: 'Front door',
    hint: 'Go outside',
    x: (HOUSE_DOORS.front.x0 + HOUSE_DOORS.front.x1) / 2,
    z: 3.9,
    spot: [HOUSE_DOOR_SPOT.x, HOUSE_DOOR_SPOT.z],
    face: [HOUSE_DOOR_SPOT.x, 4.4],
    area: 'house',
    floor: 0,
  },
  ...HOUSE_STAIRS.flatMap((s): StationDef[] => {
    const x = (s.x0 + s.x1) / 2;
    const up = s.from + 1;
    return [
      {
        id: `houseStairs:${s.from}:${up}`,
        kind: 'houseStairs',
        name: 'Stairs',
        hint: up === 1 ? 'Up to the plant loft' : 'Up to the tower gallery',
        x,
        z: s.bottomZ - 0.4,
        spot: [s.bottom.x, s.bottom.z],
        face: [x, s.bottomZ],
        area: 'house',
        floor: s.from,
      },
      {
        id: `houseStairs:${up}:${s.from}`,
        kind: 'houseStairs',
        name: 'Stairs',
        hint: s.from === 0 ? 'Down to the tower hall' : 'Down to the landing',
        x,
        z: s.topZ + 0.3,
        spot: [s.top.x, s.top.z],
        face: [x, s.topZ + 0.5],
        area: 'house',
        floor: up as 1 | 2,
      },
    ];
  }),
  ...HOUSE_SLOTS.map(
    (s, i): StationDef => ({
      id: `houseSlot:${i}`,
      kind: 'houseSlot',
      name: `${HOUSE_ROOM_NAMES[s.room]} plant spot`,
      hint: 'Place a plant here',
      x: s.x,
      z: s.z,
      spot: s.spot,
      face: [s.x, s.z],
      area: 'house',
      floor: s.floor,
      slot: i,
    }),
  ),
);

/** An indoor plant spot station's name and position, in the layout before or after the cabin upgrade. */
function interiorSlotPlace(slot: InteriorSlot, upgraded: boolean) {
  const s = slotLayout(slot, upgraded);
  return { name: `${ROOM_NAMES[s.room]} plant spot`, x: s.x, z: s.z, spot: s.spot, face: [s.x, s.z] as [number, number] };
}

/**
 * Moves the indoor plant spot stations to the layout before or after the cabin upgrade (some spots
 * move, and the old living room's become the garden room's). The interior calls this as it's built
 * and when its wing is added, so the stations always match the interior on show.
 */
export function setUpgradedSlots(upgraded: boolean) {
  for (const st of STATIONS) {
    const slot = st.kind === 'slot' && st.slot !== undefined ? DECOR_SLOTS[st.slot]?.interior : undefined;
    if (slot) Object.assign(st, interiorSlotPlace(slot, upgraded));
  }
}

/**
 * Stake lanterns out in the world, for light at night: at the outer corners of the workbench and the
 * potting table, and at the garden field's far corners (away from the cabin). (The bridge's sit on its pillars, see
 * world/lanterns.ts.) Scattered props keep clear of them.
 */
export const GROUND_LANTERNS: { x: number; z: number; light?: boolean }[] = [
  { x: 4.7, z: -1.25, light: true }, // workbench
  { x: 4.7, z: 2.45, light: true }, // potting table
  { x: FIELD.x - FIELD.halfX - 0.3, z: FIELD.z + FIELD.halfZ + 0.2, light: true }, // garden field, far corners
  { x: FIELD.x + FIELD.halfX + 0.3, z: FIELD.z + FIELD.halfZ + 0.2 },
];

export const ROCK_NODE_COUNT = ROCK_SPOTS.length;

export const stationById = (id: string) => STATIONS.find((s) => s.id === id);

/** Pots on the potting table: one per propagation slot, along the table top (offsets from its centre). */
export const TABLE_SLOTS: [number, number][] = [
  [-0.6, -0.12],
  [-0.2, -0.12],
  [0.2, -0.12],
  [0.6, -0.12],
  [-0.4, 0.18],
  [0.4, 0.18],
];

/** The taxi drives in the lane nearest the river, this far from the road's centre line. */
export const TAXI_LANE = -0.45;

/** Where the taxi stops (z along the road) and the player steps out, at the head of the path. */
export const ARRIVAL = {
  taxiStop: { x: roadCenterX(0.2) + TAXI_LANE, z: 0.2 },
  /** The taxi appears and disappears in the mist beyond the walkable area. */
  taxiFrom: -34,
  taxiTo: 34,
  spawn: { x: 11.5, z: -0.15 },
};

/** West of this x is the cabin side of the river, closed until the controls tutorial is done. */
export const GATE_X = 7.0;
