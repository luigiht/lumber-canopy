import { PALETTE as P } from '../palette';
import { VoxelModel, shades } from '../VoxelModel';
import { hash3 } from '../rng';

/* Voxel models for the cabin interior (1 voxel = 1/16 tile). Each is pivoted at the centre of its
 * footprint on the floor, unless noted. Colours are kept local so the inside reads warm and cosy. */

/** Window glass colours, for the panes' frost and raindrops (see voxel/surfaces.ts). */
export const GLASS_COLORS = [0x9cc9e0, 0xd3ecf6];

const C = {
  plank: 0xb98552,
  plankLight: 0xcf9a62,
  plankDark: 0x936338,
  plankSeam: 0x6e4527,
  wall: 0x8f5d36,
  wallLight: 0xa56d40,
  wallDark: 0x744a2a,
  trim: P.honey,
  glass: GLASS_COLORS[0],
  glassLight: GLASS_COLORS[1],
  tile: 0xd8d2c4,
  tileDark: 0x9f9a8e,
  rust: 0xa5523a,
  rustDark: 0x7c3a28,
  rustLight: 0xc46c4e,
  teal: 0x4d7a76,
  tealDark: 0x365956,
  cream: 0xeee3c8,
  creamDark: 0xd2c4a0,
  iron: 0x34363c,
  ironLight: 0x51545c,
  fire: 0xffa040,
  fireHot: 0xffd27a,
  white: 0xf2efe6,
  blanket: 0x5b7aa6,
  blanketDark: 0x405d86,
  book: [0x9c3b2e, 0x3f6a8a, 0xc49a3a, 0x4f7a3a, 0x6b4a8a],
  // Forest-green upholstery and a green-and-gold rug, as in the cabin asset sheets.
  moss: 0x4f6a3a,
  mossDark: 0x3a5029,
  mossLight: 0x6a8a4a,
  gold: 0xc49a3a,
  goldDark: 0x9a7428,
  log: 0x7a4d2b,
  logLight: 0x8f5d36,
  logDark: 0x5e3a20,
  beam: P.honey,
  beamDark: 0x8a5a31,
};

// ---- Structure ------------------------------------------------------------------------------

/** Ground floor (`w` × `d` voxels): wide planks in the living room, stone tiles in the kitchen. */
export function groundFloor(w: number, d: number, kitchenFromX: number): VoxelModel {
  const m = new VoxelModel(w, 4, d);
  m.box(0, 0, 0, w - 1, 3, d - 1, (x, _y, z) => {
    if (x >= kitchenFromX) {
      const edge = x % 8 === 0 || z % 8 === 0;
      return edge ? C.tileDark : ((x >> 3) + (z >> 3)) % 2 ? C.tile : C.creamDark;
    }
    const row = Math.floor(z / 6);
    const off = (row * 23) % 40;
    if (z % 6 === 5 || (x + off) % 40 === 0) return C.plankSeam;
    return [C.plank, C.plankLight, C.plankDark][Math.floor(hash3(Math.floor((x + off) / 40), row, 3) * 3)];
  });
  return m;
}

/** Loft floor over the back half (`w` × `d` voxels), with beams below. The stairs arrive at its front edge. */
export function loftFloor(w: number, d: number): VoxelModel {
  const m = new VoxelModel(w, 4, d);
  m.box(0, 0, 0, w - 1, 3, d - 1, (x, y, z) => {
    if (y === 0) return x % 24 < 3 ? C.beamDark : C.plankDark; // beams underneath
    return z % 6 === 5 ? C.plankSeam : [C.plank, C.plankLight][Math.floor(hash3(x >> 5, z >> 3, 5) * 2)];
  });
  return m;
}

/** Railing along the loft edge: honey posts and handrail with turned balusters. Long axis along x. */
export function railing(length: number): VoxelModel {
  const m = new VoxelModel(length, 15, 2);
  for (let x = 0; x < length; x++) {
    m.box(x, 12, 0, x, 13, 1, C.trim);
    m.set(x, 14, 0, C.beamDark);
    m.box(x, 1, 0, x, 1, 1, C.beamDark);
    if (x % 16 < 2 || x === length - 1) m.box(x, 0, 0, x, 14, 1, C.beam);
    else if (x % 4 === 0) m.box(x, 2, 0, x, 11, 0, (_x, y) => (y % 5 === 0 ? C.plankLight : C.plank));
  }
  return m;
}

/** Staircase rising toward -z: bottom step at the +z end. */
export function stairs(width: number, depth: number, rise: number, steps: number): VoxelModel {
  const m = new VoxelModel(width, rise, depth);
  for (let i = 0; i < steps; i++) {
    const zFront = Math.round(depth - (i * depth) / steps) - 1;
    const zBack = Math.round(depth - ((i + 1) * depth) / steps);
    const top = Math.round(((i + 1) * rise) / steps) - 1;
    m.box(0, 0, zBack, width - 1, top, zFront, (x, y, z) =>
      y === top ? (z === zFront ? C.plankDark : C.plankLight) : x === 0 || x === width - 1 ? C.plankSeam : C.plank,
    );
  }
  return m;
}

export interface WallOpening {
  /** Along the wall, in voxels from its start. */
  from: number;
  to: number;
  /** Height range in voxels above the floor. */
  bottom: number;
  top: number;
  door?: boolean;
}

/**
 * A plank wall, `length` long (along x), with windows and doors. Pivot at the centre of the base;
 * rotate it into place. Windows get a honey frame, glass and a cross mullion.
 */
export function wall(length: number, height: number, openings: WallOpening[], gable = 0): VoxelModel {
  const m = new VoxelModel(length, height + gable, 4);
  // Stacked logs: rounded courses five voxels high with a dark chink line between them.
  const log = (x: number, y: number) => {
    const course = Math.floor(y / 5);
    if (y % 5 === 4) return C.logDark;
    const t = hash3(Math.floor((x + course * 23) / 40), course, 9);
    return y % 5 === 0 ? C.logLight : t < 0.5 ? C.log : C.wall;
  };
  m.box(0, 0, 0, length - 1, height - 1, 3, log);
  // A gable end: the wall keeps rising to a peak under the roof.
  const mid = (length - 1) / 2;
  for (let y = height; y < height + gable; y++)
    for (let x = 0; x < length; x++) if (Math.abs(x - mid) <= ((height + gable - 1 - y) / gable) * mid) m.box(x, y, 0, x, y, 3, log(x, y));
  // Timber frame: posts every two tiles and at the ends, a beam along the top, a skirting board.
  for (let x = 0; x < length; x++) if (x % 32 < 3 || x >= length - 3) m.box(x, 0, 3, x, height - 1, 3, x % 32 === 1 ? C.beam : C.beamDark);
  m.box(0, height - 3, 2, length - 1, height - 1, 3, (_x, y) => (y === height - 1 ? C.beamDark : C.beam));
  m.box(0, 0, 0, length - 1, 1, 3, C.plankSeam);
  if (gable) {
    // Rafters along both slopes of the gable, and a king post up the middle.
    for (let x = 0; x < length; x++) {
      const top = height + gable - 1 - Math.round((Math.abs(x - mid) / mid) * gable);
      if (top >= height) m.box(x, Math.max(height, top - 2), 2, x, top, 3, C.beam);
    }
    m.box(Math.floor(mid) - 1, height, 3, Math.ceil(mid) + 1, height + gable - 1, 3, C.beam);
  }
  for (const o of openings) {
    m.box(o.from - 1, o.bottom - 1, 0, o.to + 1, o.top + 1, 3, C.trim);
    for (let x = o.from; x <= o.to; x++)
      for (let y = o.bottom; y <= o.top; y++)
        for (let z = 0; z < 4; z++) {
          if (o.door) m.grid.clear(x, y, z);
          else {
            const mid = x === Math.floor((o.from + o.to) / 2) || y === Math.floor((o.bottom + o.top) / 2);
            if (z === 1 || z === 2) m.grid.set(x, y, z, mid ? C.trim : (x + y) % 9 === 0 ? C.glassLight : C.glass);
            else m.grid.clear(x, y, z);
          }
        }
    if (o.door) m.box(o.from - 1, 0, 0, o.to + 1, 0, 3, C.trim);
  }
  return m;
}

// ---- Furniture ------------------------------------------------------------------------------

/** Three-seat sofa; its back is on the -z side. */
export function sofa(): VoxelModel {
  const m = new VoxelModel(36, 14, 15);
  m.box(0, 0, 0, 35, 1, 14, C.plankSeam); // wooden base
  m.box(0, 2, 0, 35, 5, 14, C.mossDark);
  m.box(2, 6, 4, 33, 7, 14, (x) => (x % 11 === 0 ? C.mossDark : C.moss));
  m.box(0, 6, 0, 35, 13, 4, (x, y) => (y === 13 ? C.mossLight : x % 12 === 0 ? C.mossDark : C.moss));
  for (const x of [0, 1, 34, 35]) m.box(x, 6, 0, x, 10, 14, C.plankDark); // wooden arms
  m.box(4, 8, 5, 9, 11, 6, C.cream); // cushions
  m.box(26, 8, 5, 31, 11, 6, C.gold);
  m.box(15, 8, 5, 20, 11, 6, C.rust);
  return m;
}

export function coffeeTable(): VoxelModel {
  const m = new VoxelModel(20, 7, 12);
  m.box(0, 5, 0, 19, 6, 11, C.plankLight);
  for (const [x, z] of [[1, 1], [17, 1], [1, 9], [17, 9]]) m.box(x, 0, z, x + 1, 4, z + 1, C.plankSeam);
  m.box(12, 7 - 1, 4, 15, 6, 7, C.cream); // a book
  return m;
}

export function rug(w: number, d: number, main: number, border: number): VoxelModel {
  const m = new VoxelModel(w, 1, d);
  m.box(0, 0, 0, w - 1, 0, d - 1, (x, _y, z) => {
    const e = Math.min(x, z, w - 1 - x, d - 1 - z);
    if (e === 0) return border;
    if (e === 2) return C.cream;
    if (e < 4) return main;
    // A diamond medallion in the middle and little motifs around it.
    const dx = Math.abs(x - (w - 1) / 2) / (w / 2);
    const dz = Math.abs(z - (d - 1) / 2) / (d / 2);
    const r = dx + dz;
    if (Math.abs(r - 0.55) < 0.06) return C.cream;
    if (r < 0.5) return Math.abs(r - 0.25) < 0.07 ? border : main;
    return (x + z) % 10 === 0 || (x - z + 100) % 10 === 0 ? border : main;
  });
  return m;
}

/**
 * Stone fireplace against a wall (back on -x): a wide hearth, a firebox with a glowing fire and logs,
 * a honey mantel with candles and a jar, and the chimney breast rising `height` voxels to the roof.
 * Depth along x is 16, width along z is 32.
 */
export function fireplace(height: number): VoxelModel {
  const m = new VoxelModel(16, height, 32);
  const stone = (x: number, y: number, z: number) => {
    const u = z + x;
    const row = Math.floor(y / 3);
    const shifted = u + (row % 2) * 3;
    if (y % 3 === 2 || shifted % 5 === 0) return 0x4e4d4a;
    return [P.stoneLight, P.stone, P.stone, P.stoneDark][Math.floor(hash3(Math.floor(shifted / 5), row, 4) * 4)];
  };
  m.box(0, 0, 0, 15, 1, 31, P.stoneDark); // hearth
  m.box(0, 2, 2, 11, 22, 29, stone); // firebox surround
  m.box(5, 2, 8, 11, 12, 23, C.iron); // firebox opening (dark)
  m.box(5, 13, 7, 11, 13, 24, P.stoneLight); // lintel
  m.box(6, 2, 10, 9, 3, 21, (x, _y, z) => ((x + z) % 3 === 0 ? P.stumpRing : P.bark)); // logs
  m.box(7, 4, 11, 10, 7, 20, (x, y) => (y > 5 || x === 10 ? C.fireHot : C.fire)); // flames
  m.box(8, 8, 13, 9, 9, 18, C.fire);
  m.box(0, 23, 0, 13, 24, 31, (x) => (x === 13 ? C.beamDark : C.beam)); // mantel
  m.box(10, 25, 4, 11, 28, 5, C.cream); // candles
  m.box(10, 25, 26, 11, 27, 27, C.cream);
  m.set(10, 29, 4, C.fireHot);
  m.set(10, 28, 26, C.fireHot);
  m.box(9, 25, 14, 12, 29, 17, C.glass); // a jar
  m.box(0, 25, 6, 8, height - 1, 25, stone); // chimney breast
  return m;
}

/** Armchair in green with wooden arms and a gold cushion; back on the -z side. */
export function armchair(): VoxelModel {
  const m = new VoxelModel(14, 14, 14);
  m.box(0, 0, 0, 13, 1, 13, C.plankSeam);
  m.box(0, 2, 0, 13, 5, 13, C.mossDark);
  m.box(2, 6, 4, 11, 7, 13, C.moss);
  m.box(0, 6, 0, 13, 13, 3, (_x, y) => (y === 13 ? C.mossLight : C.moss));
  for (const x of [0, 1, 12, 13]) m.box(x, 6, 0, x, 10, 13, C.plankDark);
  m.box(4, 8, 4, 9, 10, 5, C.gold);
  return m;
}

/** Small round-ish side table with a lantern on it. */
export function sideTable(): VoxelModel {
  const m = new VoxelModel(8, 14, 8);
  m.box(0, 8, 0, 7, 9, 7, C.plankLight);
  for (const [x, z] of [[1, 1], [5, 1], [1, 5], [5, 5]]) m.box(x, 0, z, x + 1, 7, z + 1, C.plankSeam);
  m.box(2, 3, 2, 5, 3, 5, C.plankDark); // lower shelf
  m.box(3, 10, 3, 4, 10, 4, C.iron);
  m.box(3, 11, 3, 4, 12, 4, C.fireHot);
  m.box(3, 13, 3, 4, 13, 4, C.iron);
  return m;
}

/** Bookshelf with rows of coloured books; back on the -z side. */
export function bookshelf(): VoxelModel {
  const m = new VoxelModel(13, 36, 7);
  m.box(0, 0, 0, 12, 35, 6, C.plankDark);
  for (const y0 of [2, 11, 20, 29]) {
    m.box(1, y0, 1, 11, y0 + 6, 6, C.plankSeam);
    for (let x = 1; x <= 11; x++) {
      const h = 4 + Math.floor(hash3(x, y0, 1) * 3);
      if (hash3(x, y0, 2) < 0.15) continue;
      m.box(x, y0, 2, x, y0 + h - 1, 6, C.book[Math.floor(hash3(x, y0, 3) * C.book.length)]);
    }
  }
  return m;
}

/** Kitchen counter along the back wall: cabinets, a sink and a little iron cooktop. Back on -z. */
export function counter(width: number): VoxelModel {
  const m = new VoxelModel(width, 15, 10);
  m.box(0, 0, 0, width - 1, 13, 9, (x, y) => (y < 1 ? C.plankSeam : x % 12 === 0 ? C.plankSeam : C.teal));
  for (let x = 2; x < width; x += 12) m.box(x + 4, 9, 9, x + 5, 9, 9, C.trim); // handles
  m.box(0, 14, 0, width - 1, 14, 9, C.plankLight);
  const sink = Math.floor(width * 0.35);
  m.box(sink, 13, 2, sink + 9, 14, 8, C.tileDark);
  m.box(sink + 1, 14, 3, sink + 8, 14, 7, C.glass);
  m.box(sink + 4, 15 - 1, 1, sink + 5, 14, 1, C.ironLight);
  const cook = width - 14;
  m.box(cook, 14, 1, cook + 11, 14, 8, C.iron);
  for (const [x, z] of [[cook + 2, 2], [cook + 7, 2], [cook + 2, 6], [cook + 7, 6]]) m.box(x, 14, z, x + 2, 14, z + 1, C.ironLight);
  return m;
}

/** Wall shelf with jars and a pot. */
export function wallShelf(width: number): VoxelModel {
  const m = new VoxelModel(width, 7, 5);
  m.box(0, 0, 0, width - 1, 0, 4, C.plankDark);
  for (let x = 2; x < width - 3; x += 6) {
    const col = [C.glass, C.creamDark, C.rust][(x / 6) % 3 | 0];
    m.box(x, 1, 1, x + 2, 4, 3, col);
    m.box(x, 5, 1, x + 2, 5, 3, C.plankSeam);
  }
  return m;
}

/** Dining table, `width` voxels long (along x). */
export function table(width = 22): VoxelModel {
  const m = new VoxelModel(width, 12, 14);
  m.box(0, 10, 0, width - 1, 11, 13, (x) => (x % 7 === 6 ? C.plankDark : C.plankLight));
  for (const [x, z] of [[1, 1], [width - 3, 1], [1, 11], [width - 3, 11]]) m.box(x, 0, z, x + 1, 9, z + 1, C.plankSeam);
  return m;
}

/**
 * A freestanding open shelving unit, `length` voxels long (along x) and `height` tall, open on both
 * sides to stand in a room as a divider: plank shelves on dark posts, with vases, jugs, books and a
 * little trailing pot on the lower shelves. Its top is clear for plants.
 */
export function islandShelf(length: number, height: number): VoxelModel {
  const D = 8;
  const m = new VoxelModel(length, height, D);
  for (const x of [0, Math.floor(length / 2), length - 1]) for (const z of [0, D - 1]) m.box(x, 0, z, x, height - 1, z, C.beamDark);
  const shelves = [1, Math.round(height * 0.5), height - 1];
  for (const y of shelves) m.box(0, y, 0, length - 1, y, D - 1, (x) => (x % 8 === 7 ? C.plankDark : C.plankLight));
  const mid = shelves[1] + 1;
  // Bottom shelf: a tall teal vase, a stack of books and a fat cream jug.
  m.box(3, 2, 3, 5, 7, 5, C.tealDark);
  m.box(3, 8, 3, 5, 8, 5, C.teal);
  m.box(4, 9, 4, 4, 9, 4, C.teal);
  for (let x = 9; x <= 13; x++) m.box(x, 2, 2, x, 6 - (x % 2), 6, C.book[x % C.book.length]);
  m.box(length - 9, 2, 2, length - 5, 5, 6, C.cream);
  m.box(length - 8, 6, 3, length - 6, 6, 5, C.creamDark);
  m.box(length - 4, 4, 3, length - 3, 5, 4, C.cream); // its handle
  // Middle shelf: a terracotta vase, a little trailing pot and a pair of glass bottles.
  m.box(3, mid, 3, 6, mid + 3, 5, C.rust);
  m.box(4, mid + 4, 3, 5, mid + 5, 5, C.rustLight);
  m.box(11, mid, 2, 14, mid + 2, 5, C.rustLight);
  for (const [x, z] of [[11, 2], [13, 3], [12, 5], [14, 5], [10, 4]]) m.set(x, mid + 3, z, C.moss);
  for (const [x, z] of [[10, 2], [15, 6]]) m.box(x, mid - 1, z, x, mid + 1, z, C.moss); // tendrils over the edge
  for (const [x, col] of [[length - 8, C.glass], [length - 5, C.glassLight]] as const) {
    m.box(x, mid, 3, x + 1, mid + 4, 4, col);
    m.box(x, mid + 5, 3, x + 1, mid + 5, 4, C.plankSeam);
  }
  return m;
}

/** Chair facing +z (its back on -z). */
export function chair(): VoxelModel {
  const m = new VoxelModel(8, 14, 8);
  m.box(0, 6, 0, 7, 7, 7, C.plankLight);
  for (const [x, z] of [[0, 0], [6, 0], [0, 6], [6, 6]]) m.box(x, 0, z, x + 1, 5, z + 1, C.plankSeam);
  m.box(0, 8, 0, 7, 13, 1, (_x, y) => (y % 3 === 0 ? C.plankDark : C.plankLight));
  return m;
}

/** Bed with a headboard on the -z side, quilt and pillows. */
export function bed(): VoxelModel {
  const m = new VoxelModel(30, 14, 34);
  m.box(0, 0, 0, 29, 3, 33, C.plankDark);
  m.box(0, 0, 0, 29, 13, 2, (x, y) => (y === 13 || x % 10 === 0 ? C.plankSeam : C.plankDark));
  m.box(1, 4, 3, 28, 6, 32, C.white);
  m.box(1, 7, 12, 28, 7, 32, (x, _y, z) => ((x >> 2) + (z >> 2)) % 2 ? C.blanket : C.blanketDark);
  m.box(1, 4, 31, 28, 6, 32, C.blanketDark);
  m.box(3, 7, 4, 13, 9, 9, C.cream);
  m.box(16, 7, 4, 26, 9, 9, C.cream);
  return m;
}

export function nightstand(): VoxelModel {
  const m = new VoxelModel(10, 10, 10);
  m.box(0, 0, 0, 9, 9, 9, C.plankDark);
  m.box(1, 2, 9, 8, 4, 9, C.plank);
  m.box(1, 6, 9, 8, 8, 9, C.plank);
  m.box(4, 3, 9, 5, 3, 9, C.trim);
  m.box(4, 7, 9, 5, 7, 9, C.trim);
  return m;
}

/** Low sideboard with three cupboard doors and a drawer rail; back on -z, top free for a pot. */
export function sideboard(width: number): VoxelModel {
  const m = new VoxelModel(width, 12, 9);
  for (const x of [1, width - 3]) m.box(x, 0, 1, x + 1, 1, 7, C.plankSeam); // feet
  m.box(0, 2, 0, width - 1, 10, 8, C.plankDark);
  m.box(0, 11, 0, width - 1, 11, 8, C.plankLight); // top board
  const bay = Math.floor((width - 2) / 3);
  for (let i = 0; i < 3; i++) {
    const x0 = 1 + i * bay;
    m.box(x0, 3, 8, x0 + bay - 2, 7, 8, C.plank); // door
    m.box(x0 + (bay >> 1) - 1, 5, 8, x0 + (bay >> 1) - 1, 5, 8, C.trim); // knob
  }
  m.box(1, 9, 8, width - 2, 9, 8, C.plankSeam); // drawer rail
  return m;
}

/** Wardrobe with two doors; back on -z. */
export function wardrobe(): VoxelModel {
  const m = new VoxelModel(26, 36, 9);
  m.box(0, 0, 0, 25, 35, 8, C.plankDark);
  m.box(1, 2, 8, 12, 33, 8, C.plank);
  m.box(13, 2, 8, 24, 33, 8, C.plank);
  m.box(11, 16, 8, 11, 20, 8, C.trim);
  m.box(14, 16, 8, 14, 20, 8, C.trim);
  m.box(0, 35, 0, 25, 35, 8, C.plankSeam);
  return m;
}

/** Low bookshelf (waist height) packed with books in three bays; back on -z, top free for pots. */
export function lowBookshelf(length: number): VoxelModel {
  const m = new VoxelModel(length, 18, 7);
  m.box(0, 0, 0, length - 1, 16, 6, C.plankDark);
  m.box(0, 17, 0, length - 1, 17, 6, C.plankLight); // top board
  m.box(0, 0, 0, length - 1, 0, 6, C.plankSeam); // plinth
  const dividers = [0, Math.round(length / 3), Math.round((2 * length) / 3), length - 1];
  for (const [y0, y1] of [
    [2, 8],
    [10, 15],
  ]) {
    for (let b = 0; b < dividers.length - 1; b++) {
      const x0 = dividers[b] + 1;
      const x1 = dividers[b + 1] - 1;
      m.box(x0, y0, 1, x1, y1, 6, C.plankSeam); // shadowed bay
      // Books fill each bay: varied heights and colours, the odd one leaning.
      for (let x = x0; x <= x1; x++) {
        const h = y1 - y0 - Math.floor(hash3(x, y0, 7) * 3);
        const col = C.book[Math.floor(hash3(x, y0, 8) * C.book.length)];
        m.box(x, y0, 2, x, y0 + h, 6, col);
        if (hash3(x, y0, 9) < 0.25) m.set(x, y0 + h, 6, C.cream); // a light spine
      }
    }
  }
  return m;
}

/** Record player: walnut plinth, black platter with a red label, silver tonearm. */
export function recordPlayer(): VoxelModel {
  const m = new VoxelModel(10, 4, 9);
  m.box(0, 0, 0, 9, 1, 8, P.walnut);
  m.box(0, 0, 8, 9, 1, 8, P.walnutDark);
  for (let x = 0; x < 10; x++)
    for (let z = 0; z < 9; z++) {
      const d = Math.hypot(x - 3.5, z - 4);
      if (d <= 3.6) m.set(x, 2, z, d < 1 ? 0xc0392b : d > 2.2 && d < 2.8 ? 0x3a3a40 : 0x1b1a1d);
    }
  m.box(8, 2, 1, 8, 3, 1, 0xd8dade); // tonearm post
  m.box(8, 3, 2, 8, 3, 5, 0xc9ccd2); // arm
  m.box(7, 3, 5, 7, 3, 5, 0xc9ccd2); // headshell
  m.set(8, 2, 7, 0xe0b84a); // speed knob
  return m;
}

/** Small table lamp. */
export function tableLamp(): VoxelModel {
  const m = new VoxelModel(5, 9, 5);
  m.box(1, 0, 1, 3, 1, 3, C.iron);
  m.box(2, 2, 2, 2, 4, 2, C.iron);
  m.box(0, 5, 0, 4, 8, 4, C.cream);
  return m;
}

/** A standing lamp: an iron foot and pole under a cream shade, `FLOOR_LAMP_SHADE` voxels up. */
export const FLOOR_LAMP_SHADE = 22;
export function floorLamp(): VoxelModel {
  const m = new VoxelModel(7, FLOOR_LAMP_SHADE + 8, 7);
  m.box(1, 0, 1, 5, 1, 5, C.iron);
  m.box(3, 2, 3, 3, FLOOR_LAMP_SHADE - 1, 3, C.iron);
  m.box(0, FLOOR_LAMP_SHADE, 0, 6, FLOOR_LAMP_SHADE + 7, 6, C.cream);
  return m;
}

/**
 * A garden lantern on a post, for the plant rooms: a verdigris iron post on a stepped foot, a square
 * lantern head with warm lit panes between dark corner posts, and a stepped cap with a gold finial.
 * The head's panes span `GARDEN_LAMP_HEAD` voxels up to five above it.
 */
export const GARDEN_LAMP_HEAD = 23;
export function gardenLamp(): VoxelModel {
  const H = GARDEN_LAMP_HEAD;
  const m = new VoxelModel(7, H + 9, 7);
  m.box(1, 0, 1, 5, 1, 5, C.tealDark);
  m.box(2, 2, 2, 4, 2, 4, C.teal);
  m.box(3, 3, 3, 3, H - 3, 3, C.teal);
  m.box(2, H - 2, 2, 4, H - 2, 4, C.tealDark);
  m.box(1, H - 1, 1, 5, H - 1, 5, C.tealDark);
  m.box(1, H, 1, 5, H + 4, 5, (x, y, z) => ((x + z + y) % 5 === 0 ? C.fireHot : C.cream));
  for (const [x, z] of [[1, 1], [5, 1], [1, 5], [5, 5]]) m.box(x, H, z, x, H + 4, z, C.tealDark);
  m.box(0, H + 5, 0, 6, H + 5, 6, C.tealDark);
  m.box(1, H + 6, 1, 5, H + 6, 5, C.teal);
  m.box(2, H + 7, 2, 4, H + 7, 4, C.tealDark);
  m.set(3, H + 8, 3, C.gold);
  return m;
}

/** Empty spot waiting for a plant: a terracotta saucer with a little soil. */
export function saucer(): VoxelModel {
  const m = new VoxelModel(8, 2, 8);
  m.box(1, 0, 1, 6, 0, 6, P.terracottaDark);
  m.box(0, 1, 0, 7, 1, 7, P.terracotta);
  m.box(1, 1, 1, 6, 1, 6, P.terracottaLight);
  m.box(2, 1, 2, 5, 1, 5, P.potSoil);
  m.grid.clear(0, 1, 0);
  m.grid.clear(7, 1, 0);
  m.grid.clear(0, 1, 7);
  m.grid.clear(7, 1, 7);
  return m;
}

/** Shades for any extra trim. */
export const woodShades = shades([C.plank, C.plankLight, C.plankDark]);

/**
 * The naturalist's curio cabinet (the reward for a complete journal): a low glass-fronted case with
 * pressed leaves, an autumn leaf, a feather, river stones, a pine cone and a jar of seeds on its
 * shelves. Back on -z, like the bookshelves.
 */
export function curioCabinet(): VoxelModel {
  const W = 20;
  const m = new VoxelModel(W, 17, 7);
  m.box(0, 0, 0, W - 1, 16, 6, C.plankDark); // carcass
  m.box(0, 16, 0, W - 1, 16, 6, C.trim); // honey top board
  m.box(0, 0, 0, W - 1, 0, 6, C.plankSeam); // plinth
  // Two open bays with a dark back, then the treasures on their shelves.
  for (const [y0, y1] of [
    [2, 7],
    [9, 14],
  ]) {
    for (let x = 1; x <= W - 2; x++)
      for (let y = y0; y <= y1; y++) {
        for (let z = 2; z <= 6; z++) m.grid.clear(x, y, z);
        m.set(x, y, 1, C.plankSeam);
      }
  }
  // Lower shelf: river stones, a pine cone, a jar of seeds.
  m.box(2, 2, 3, 4, 3, 5, C.tileDark);
  m.box(5, 2, 3, 6, 2, 4, C.tile);
  m.box(8, 2, 3, 9, 5, 4, C.logDark);
  m.box(8, 3, 3, 9, 4, 4, C.log);
  m.box(12, 2, 3, 15, 6, 5, C.glass);
  m.box(13, 2, 4, 14, 4, 4, C.gold);
  m.box(12, 7, 3, 15, 7, 5, C.rust); // jar lid
  m.box(16, 2, 3, 17, 3, 4, C.tileDark);
  // Upper shelf: pressed leaves on little stands, an autumn leaf, a feather.
  for (const [x, col] of [
    [2, C.moss],
    [5, C.mossLight],
  ] as const) {
    m.box(x, 9, 2, x + 2, 13, 2, col);
    m.set(x + 1, 9, 3, C.plankLight);
  }
  m.box(9, 9, 2, 11, 12, 2, C.rustLight);
  m.set(10, 13, 2, C.rust);
  m.box(14, 9, 3, 14, 14, 3, C.white); // feather quill and vane
  m.box(15, 11, 3, 15, 14, 3, C.cream);
  m.set(15, 14, 3, C.rust);
  // Glass doors: a frame with mullions; the panes left clear so the treasures show.
  m.box(0, 1, 6, W - 1, 1, 6, C.trim);
  m.box(0, 8, 6, W - 1, 8, 6, C.trim);
  m.box(0, 15, 6, W - 1, 15, 6, C.trim);
  for (const x of [0, Math.floor(W / 2), W - 1]) m.box(x, 1, 6, x, 15, 6, C.trim);
  m.set(Math.floor(W / 2) - 1, 5, 6, C.gold);
  m.set(Math.floor(W / 2) + 1, 12, 6, C.gold);
  return m;
}

// ---- Plant furniture ------------------------------------------------------------------------

/** Height in voxels from the bottom of a floating shelf's brackets to its top board. */
export const FLOATING_SHELF_H = 5;

/**
 * A floating wall shelf for one plant: a thick honey-edged board on two dark iron brackets. Back on
 * -z (against the wall); the pivot is at the brackets' foot, so the board's top is FLOATING_SHELF_H up.
 */
export function floatingShelf(width = 16): VoxelModel {
  const m = new VoxelModel(width, FLOATING_SHELF_H, 8);
  m.box(0, 3, 0, width - 1, 4, 7, (x, y, z) => (y === 4 ? (x % 7 === 3 ? C.plank : C.plankLight) : z === 7 ? C.trim : C.plankDark));
  // L-brackets: a strip down the wall and a diagonal brace under the board.
  for (const x of [2, width - 3]) {
    m.box(x, 0, 0, x, 2, 0, C.iron);
    for (let i = 0; i < 3; i++) m.set(x, 2 - i, i + 1, C.ironLight);
  }
  return m;
}

/**
 * Stepped plant stand: two slatted steps side by side, a low one (`low` voxels) and a high one
 * (`high`), so the pots stand at different heights without one above the other. Back on -z; the
 * low step is at the -x end. Each step is 15 voxels wide.
 */
export function plantStand(low: number, high: number): VoxelModel {
  const W = 30;
  const D = 9;
  const m = new VoxelModel(W, high, D);
  for (const [x0, top] of [
    [0, low],
    [15, high],
  ]) {
    const x1 = x0 + 14;
    // Slatted top board with a darker lip, on four square legs with a stretcher shelf between.
    m.box(x0, top - 2, 0, x1, top - 1, D - 1, (x, y, z) => (y === top - 1 ? (z % 3 === 2 ? C.plankSeam : C.plankLight) : C.plankDark));
    for (const x of [x0, x1 - 1]) for (const z of [0, D - 2]) m.box(x, 0, z, x + 1, top - 3, z + 1, C.plankDark);
    if (top > 10) m.box(x0 + 1, 3, 1, x1 - 1, 3, D - 2, (x) => (x % 3 === 0 ? C.plankSeam : C.plank));
  }
  // A watering can and a stack of terracotta pots on the high step's lower shelf.
  m.box(18, 4, 2, 21, 6, 5, C.tealDark);
  m.box(19, 7, 3, 20, 7, 4, C.teal);
  m.box(22, 6, 3, 23, 6, 3, C.tealDark);
  m.box(24, 4, 2, 27, 5, 5, P.terracottaDark);
  m.box(24, 6, 2, 27, 6, 5, P.terracotta);
  return m;
}

/**
 * Open kitchen shelving rack: iron uprights and three plank shelves holding crocks, jars and
 * cookbooks; the top board is free for a pot. Back on -z, `height` voxels tall.
 */
export function kitchenRack(height: number): VoxelModel {
  const W = 19;
  const D = 8;
  const m = new VoxelModel(W, height, D);
  for (const x of [0, W - 1]) for (const z of [0, D - 1]) m.box(x, 0, z, x, height - 1, z, C.iron);
  const shelves = [1, Math.round(height * 0.45), height - 1];
  for (const y of shelves) m.box(0, y, 0, W - 1, y, D - 1, (x) => (x % 6 === 5 ? C.plankDark : C.plankLight));
  // Bottom shelf: two stoneware crocks and a basket of onions.
  m.box(2, 2, 2, 5, 5, 5, C.cream);
  m.box(2, 5, 2, 5, 5, 5, C.creamDark);
  m.box(7, 2, 2, 9, 4, 5, C.tealDark);
  m.box(12, 2, 1, 16, 3, 6, C.gold);
  for (const [x, z] of [[13, 2], [15, 4], [13, 5]]) m.set(x, 4, z, C.rustLight);
  // Middle shelf: jars of dried beans and a row of cookbooks.
  const mid = shelves[1] + 1;
  for (const [x, col] of [[2, C.glass], [5, C.glassLight]] as const) {
    m.box(x, mid, 2, x + 2, mid + 3, 4, col);
    m.box(x, mid + 1, 3, x + 2, mid + 2, 3, C.rust);
    m.box(x, mid + 4, 2, x + 2, mid + 4, 4, C.plankSeam);
  }
  for (let x = 10; x <= 16; x++) m.box(x, mid, 2, x, mid + 4 - (x % 2), 6, C.book[x % C.book.length]);
  return m;
}

// ---- Lounge corner --------------------------------------------------------------------------

const LEATHER = 0x24201e;
const LEATHER_LIGHT = 0x3b3532;
const LEATHER_DEEP = 0x141211;
/** Rosewood veneer on the moulded shells: a warm red-brown with darker streaks of grain. */
const ROSE = 0x7a3b22;
const ROSE_DARK = 0x5a2a17;
/** The base: black cast aluminium with a polished chrome column and feet. */
const BASE_BLACK = 0x1d1d20;
const BASE_EDGE = 0x34343a;
const CHROME = 0xc8ccd2;
const CHROME_DARK = 0x8f939a;

/** Rosewood with long dark streaks of grain running along the shell. */
const rosewood = (x: number, y: number, z: number) => {
  const g = (y * 5 + z * 2 + Math.floor(x / 3)) % 11;
  return g === 0 || hash3(x, y, z) < 0.12 ? ROSE_DARK : ROSE;
};

/**
 * A black star base: `spokes` flat arms sloping down from the hub to rounded feet, a chrome column
 * `post` voxels high, and a chrome glide under each foot. Centred on (cx, cz).
 */
function starBase(m: VoxelModel, cx: number, cz: number, reach: number, post: number, spokes: number) {
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2 + Math.PI / 2;
    for (let t = 1; t <= reach; t += 0.5) {
      const x = cx + Math.cos(a) * t;
      const z = cz + Math.sin(a) * t;
      m.set(x, t < reach * 0.5 ? 2 : 1, z, t > reach - 1 ? BASE_EDGE : BASE_BLACK);
    }
    m.set(cx + Math.cos(a) * reach, 0, cz + Math.sin(a) * reach, CHROME_DARK);
  }
  m.box(cx - 1, 1, cz - 1, cx, 2, cz, BASE_BLACK); // hub
  m.box(cx - 1, 3, cz - 1, cx, post, cz, (_x, y) => (y === post ? CHROME_DARK : CHROME)); // column
}

/**
 * A plump leather cushion filling the box: its top edges rounded off and catching the light, and
 * `buttons` pulling the top surface in, each with a soft dimple of creases around it.
 */
function leatherPad(m: VoxelModel, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, buttons: [number, number][] = []) {
  m.box(x0, y0, z0, x1, y1, z1, (x, y, z) => (y === y1 && (x === x0 || x === x1 || z === z0 || z === z1) ? LEATHER_LIGHT : LEATHER));
  for (const x of [x0, x1]) for (const z of [z0, z1]) m.grid.clear(x, y1, z);
  for (const [bx, bz] of buttons) {
    m.set(bx, y1, bz, LEATHER_DEEP);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) m.set(bx + dx, y1, bz + dz, LEATHER);
  }
}

/**
 * The lounge chair, after the mid-century classic: two moulded rosewood shells — a deep seat bucket
 * and a reclined back — each holding a thick buttoned black leather cushion; padded black leather
 * arms reaching forward from the back; and a black five-star swivel base with a chrome column. Its
 * seat faces +z (back on -z).
 */
export function loungeChair(): VoxelModel {
  const W = 18;
  const D = 18;
  const m = new VoxelModel(W, 20, D);
  const s0 = 2; // shell sides
  const s1 = W - 3;
  starBase(m, W / 2, 9, 7.5, 5, 5);

  // Seat bucket: a curved bottom (a voxel higher at the front, so the seat tips back), sides that
  // sweep down from the back to the front, and a raised back wall.
  const seatTop = (z: number) => 11 - Math.round(((z - 5) / 11) * 3); // the sides' rim, 11 at the back to 8 at the front
  for (let z = 5; z <= D - 2; z++) {
    const bottom = z > 11 ? 7 : 6;
    m.box(s0 + 1, bottom, z, s1 - 1, bottom, z, rosewood);
    if (z === D - 2) m.box(s0 + 1, bottom, z, s1 - 1, bottom + 1, z, rosewood); // the front lip
    for (const x of [s0, s1]) m.box(x, bottom, z, x, seatTop(z), z, rosewood);
  }
  m.box(s0, 6, 4, s1, 12, 4, rosewood); // the bucket's back wall
  // The seat cushion: thick, sitting down inside the bucket, rolling over the front edge.
  leatherPad(m, s0 + 1, 8, 5, s1 - 1, 10, D - 2, [[W / 2 - 1, 10]]);
  m.box(s0 + 2, 8, D - 1, s1 - 2, 9, D - 1, LEATHER);

  // Back: a reclined shell from just behind the seat, with its cushion; sides wrap forward a voxel.
  // `backZ` is the cushion's back face; the shell is a voxel behind it.
  const backZ = (y: number) => Math.max(2, 6 - Math.floor((y - 10) / 3));
  const shell = (y0: number, y1: number, buttons: number[]) => {
    for (let y = y0; y <= y1; y++) {
      const z = backZ(y) - 1;
      const top = y === y1;
      // The shell, its sides curling forward round the cushion.
      m.box(s0, y, z, s1, y, z, rosewood);
      for (const x of [s0, s1]) m.box(x, y, z + 1, x, y, z + 2, rosewood);
      // The cushion: three voxels deep, puffed at the middle, rounded where it meets the rim.
      const front = z + 3;
      m.box(s0 + 1, y, z + 1, s1 - 1, y, front, (x, _yy, zz) => {
        if (zz === front && (x === s0 + 1 || x === s1 - 1)) return LEATHER_DEEP;
        if (zz === front && (top || y === y0)) return LEATHER_LIGHT;
        return LEATHER;
      });
      if (y === y0 || top) for (const x of [s0 + 1, s1 - 1]) m.grid.clear(x, y, front);
    }
    for (const by of buttons) for (const bx of [W / 2 - 3, W / 2 + 2]) m.set(bx, by, backZ(by) + 2, LEATHER_DEEP);
  };
  shell(11, 19, [15]);
  // Round off the back's top corners.
  for (const x of [s0, s1]) for (let z = 0; z < 6; z++) m.grid.clear(x, 19, z);

  // Arms: thick black leather rests reaching forward from the back shell, rounded at the front, on
  // a leather-wrapped support that curves down into the seat bucket's side.
  for (const [x0, x1] of [
    [0, 1],
    [W - 2, W - 1],
  ]) {
    leatherPad(m, x0, 13, 5, x1, 14, D - 4);
    m.box(x0, 12, 6, x1, 12, D - 5, LEATHER_DEEP); // its shadowed underside
    const inner = x0 === 0 ? s0 - 1 : s1 + 1;
    m.box(inner, 9, D - 7, inner, 11, D - 6, LEATHER); // support down to the seat
  }
  return m;
}

/**
 * The matching ottoman: a deep rosewood shell, a thick domed leather cushion tufted
 * with buttons, raised on a black four-star base with a chrome column.
 */
export function ottoman(): VoxelModel {
  const W = 18;
  const D = 14;
  const m = new VoxelModel(W, 13, D);
  starBase(m, W / 2, D / 2, 7, 6, 4);
  // Shell: a shallow tray whose sides curve up round the cushion, higher at the sides than the ends.
  m.box(2, 7, 2, W - 3, 7, D - 3, rosewood);
  for (let x = 1; x <= W - 2; x++)
    for (let z = 1; z <= D - 2; z++) {
      const edge = x === 1 || x === W - 2 || z === 1 || z === D - 2;
      if (!edge) continue;
      const top = x === 1 || x === W - 2 ? 9 : 8;
      m.box(x, 7, z, x, top, z, rosewood);
    }
  for (const x of [1, W - 2]) for (const z of [1, D - 2]) m.grid.clear(x, 9, z);
  // Cushion: fills the shell and domes up above it, with four buttons and a centre one.
  leatherPad(m, 2, 8, 2, W - 3, 11, D - 3);
  // The dome on top, tufted with four buttons round a centre one.
  leatherPad(m, 4, 12, 4, W - 5, 12, D - 5, [
    [6, 5],
    [W - 7, 5],
    [6, D - 6],
    [W - 7, D - 6],
    [W / 2, D / 2],
  ]);
  return m;
}

/** Small low walnut table, square with tapered legs, its top `top` voxels up and free for a pot. */
export function smallTable(top: number): VoxelModel {
  const S = 9;
  const m = new VoxelModel(S, top, S);
  m.box(0, top - 1, 0, S - 1, top - 1, S - 1, (x, _y, z) => (x === 0 || z === 0 || x === S - 1 || z === S - 1 ? P.walnutDark : P.walnut));
  for (const [x, z] of [[1, 1], [S - 2, 1], [1, S - 2], [S - 2, S - 2]]) m.box(x, 0, z, x, top - 2, z, P.walnutDark);
  // Stretcher frame between the legs.
  for (const z of [1, S - 2]) m.box(1, 2, z, S - 2, 2, z, P.walnutDark);
  for (const x of [1, S - 2]) m.box(x, 2, 1, x, 2, S - 2, P.walnutDark);
  return m;
}
