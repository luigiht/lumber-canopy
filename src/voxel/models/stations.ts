import { PALETTE as P } from '../palette';
import { VoxelModel, shades } from '../VoxelModel';
import { hash3, irange, makeRng, type Rng } from '../rng';
import type { SpeciesId } from '@/game/plants';
import { FIELD } from '@/config/field';

/* Voxel models for things the player uses: stone piles, the compost heap, the potting table,
 * the workbench, the delivery box, the taxi, potted houseplants and hand tools. 1 voxel = 1/16 tile. */

const STONES = [P.stone, P.stoneLight, P.stoneDark];

/** A low pile of loose, river-rounded stones. */
export function rockPile(rng: Rng): VoxelModel {
  const m = new VoxelModel(18, 8, 18);
  const n = irange(rng, 9, 12);
  for (let i = 0; i < n; i++) {
    const s = irange(rng, 2, 4);
    const x = irange(rng, 2, 15 - s);
    const z = irange(rng, 2, 15 - s);
    let y = 0;
    while (y < 6 && m.grid.filled(x + (s >> 1), y, z + (s >> 1))) y++;
    const col = STONES[irange(rng, 0, 2)];
    m.box(x, y, z, x + s - 1, y + Math.max(1, s - 2), z + s - 1, col);
    if (rng() < 0.3) m.set(x, y + Math.max(1, s - 2), z, P.moss);
  }
  return m;
}

/** What's left of a pile once it's gathered: a few pebbles. */
export function rockPileEmpty(rng: Rng): VoxelModel {
  const m = new VoxelModel(18, 2, 18);
  for (let i = 0; i < 4; i++) {
    const x = irange(rng, 3, 13);
    const z = irange(rng, 3, 13);
    m.box(x, 0, z, x + 1, 0, z, STONES[i % 3]);
  }
  return m;
}

/** Slatted wooden compost bin heaped with dark soil. */
export function compostHeap(): VoxelModel {
  const m = new VoxelModel(22, 12, 18);
  const soil = shades([P.soil, P.soilDark, P.earthDeep]);
  m.ellipsoid(11, 4, 9, 8, 7, 6.5, soil);
  for (let y = 0; y < 12; y++) for (let z = 0; z < 18; z++) for (let x = 0; x < 22; x++) if (y > 9) m.grid.clear(x, y, z);
  // Bits of greens on top.
  for (const [x, z] of [[7, 7], [12, 10], [15, 6], [9, 12]]) m.set(x, 10, z, P.leafLight);
  // Slats on three sides, open at the front (+z).
  for (let y = 0; y <= 8; y += 2) {
    const col = y % 4 === 0 ? P.walnut : P.honey;
    m.box(0, y, 0, 21, y, 0, col);
    m.box(0, y, 0, 0, y, 16, col);
    m.box(21, y, 0, 21, y, 16, col);
  }
  for (const [x, z] of [[0, 0], [21, 0], [0, 16], [21, 16]]) m.box(x, 0, z, x, 9, z, P.walnutDark);
  return m;
}

/** Table for potting plants, with a soil sack and spare pots on the lower shelf. Top at y = 12. */
export function pottingTable(): VoxelModel {
  const m = new VoxelModel(30, 14, 14);
  m.box(0, 10, 0, 29, 11, 13, (x) => (x % 5 === 4 ? P.walnut : P.honey));
  for (const [x, z] of [[1, 1], [27, 1], [1, 11], [27, 11]]) m.box(x, 0, z, x + 1, 9, z + 1, P.walnutDark);
  m.box(1, 3, 2, 28, 3, 11, P.walnut); // shelf
  m.box(4, 4, 4, 9, 8, 9, P.dirtLight); // soil sack
  m.box(5, 9, 5, 8, 9, 8, P.dirtDark);
  for (const x of [17, 22]) {
    m.box(x, 4, 5, x + 3, 6, 8, P.terracotta);
    m.box(x, 7, 5, x + 3, 7, 8, P.terracottaLight);
  }
  // Little trowel on top.
  m.box(25, 12, 9, 26, 12, 12, P.stoneLight);
  return m;
}

/** Workbench with a vise and a pegboard of tools. */
export function workbench(): VoxelModel {
  const m = new VoxelModel(30, 28, 16);
  m.box(0, 10, 2, 29, 12, 15, (x) => (x % 6 === 5 ? P.walnut : P.honeyLight));
  for (const [x, z] of [[1, 3], [27, 3], [1, 13], [27, 13]]) m.box(x, 0, z, x + 1, 9, z + 1, P.walnutDark);
  m.box(1, 3, 4, 28, 3, 13, P.walnut);
  // Pegboard at the back.
  m.box(0, 13, 0, 29, 27, 1, P.walnut);
  for (let y = 15; y <= 25; y += 3) for (let x = 2; x <= 27; x += 3) m.set(x, y, 2, P.walnutDark);
  // Hung tools: a saw outline and a wrench.
  m.box(4, 18, 2, 12, 21, 2, P.stoneLight);
  m.box(3, 18, 2, 3, 22, 2, P.honey);
  m.box(17, 16, 2, 17, 24, 2, P.stone);
  m.box(16, 24, 2, 18, 25, 2, P.stone);
  // Vise.
  m.box(23, 13, 10, 27, 15, 14, P.slateLight);
  m.box(24, 16, 11, 26, 16, 13, P.slate);
  // Planks waiting on top.
  m.box(5, 13, 6, 18, 13, 9, P.honey);
  m.box(7, 14, 7, 16, 14, 8, P.walnut);
  return m;
}

/** Wooden crate by the road with a sign post, where buyers collect plants. */
export function deliveryBox(): VoxelModel {
  const m = new VoxelModel(22, 26, 14);
  m.box(0, 0, 0, 13, 11, 13, (_x, y) => (y % 4 === 3 ? P.walnut : P.honey));
  m.box(0, 12, 0, 13, 12, 13, P.walnutDark); // lid
  for (const x of [0, 13]) m.box(x, 0, 0, x, 11, 0, P.walnutDark);
  // Leaf mark on the front.
  m.box(6, 4, 14, 7, 7, 14, P.leaf);
  m.set(5, 6, 14, P.leaf);
  m.set(8, 5, 14, P.leaf);
  // Post with a little sign.
  m.box(17, 0, 6, 18, 23, 7, P.walnutDark);
  m.box(15, 18, 8, 21, 23, 8, P.honeyLight);
  m.box(16, 20, 9, 20, 21, 9, P.leafDark);
  return m;
}

const TAXI = { body: 0xe7b52c, bodyDark: 0xb98e1e, glass: 0x3e4f63, tyre: 0x1f1d1d, hub: 0x9a9a9a, light: 0xfff0b0, tail: 0xb8352b };

/** A boxy taxi, long axis along z, nose toward +z. */
export function taxi(): VoxelModel {
  const m = new VoxelModel(22, 21, 44);
  m.box(1, 3, 1, 20, 9, 42, TAXI.body);
  m.box(1, 3, 1, 20, 3, 42, TAXI.bodyDark);
  // Checker stripe.
  for (let z = 2; z <= 41; z++) for (const x of [1, 20]) m.set(x, 7, z, (z >> 1) % 2 ? 0x1d1a1a : 0xf3f2ec);
  // Cabin with windows.
  m.box(3, 10, 11, 18, 16, 32, TAXI.body);
  m.box(3, 11, 12, 18, 15, 31, (x, _y, z) => (x === 3 || x === 18 || z === 12 || z === 31 ? TAXI.glass : TAXI.body));
  for (const z of [21, 22]) for (const x of [3, 18]) m.box(x, 11, z, x, 15, z, TAXI.body);
  m.box(4, 16, 12, 17, 16, 31, TAXI.bodyDark);
  // Roof sign.
  m.box(7, 17, 19, 14, 19, 24, 0xf3f2ec);
  m.box(8, 18, 18, 13, 18, 25, TAXI.body);
  // Wheels.
  for (const z0 of [6, 31]) for (const x of [0, 21]) {
    m.box(x, 0, z0, x, 4, z0 + 6, TAXI.tyre);
    m.box(x, 1, z0 + 2, x, 3, z0 + 4, TAXI.hub);
  }
  // Lights.
  for (const x of [2, 3, 18, 19]) {
    m.set(x, 7, 43, TAXI.light);
    m.set(x, 6, 43, TAXI.light);
    m.set(x, 7, 0, TAXI.tail);
  }
  return m;
}

// ---- Potted plants -------------------------------------------------------------------------

const POT = 6;
const PLANT_W = 18;
const PLANT_H = 32;
/** How much a wooden plant stand lifts the pot, in voxels. */
const STAND_H = 5;

/**
 * Pots and stands a displayed plant can sit in. Each spot keeps one style, so a room mixes them.
 * 'planter' is the wooden box that hangs on the porch railing (porch spots only).
 */
export type PotStyle = 'terracotta' | 'cream' | 'charcoal' | 'basket' | 'stand' | 'planter';
export const POT_STYLES: PotStyle[] = ['cream', 'terracotta', 'basket', 'charcoal', 'stand'];

/** The pot style for a display spot; spots on furniture skip the stand. */
export function potStyleFor(slot: number, onFurniture = false): PotStyle {
  const style = POT_STYLES[(slot * 3 + 1) % POT_STYLES.length];
  return onFurniture && style === 'stand' ? 'cream' : style;
}

const POT_COLORS: Record<Exclude<PotStyle, 'stand' | 'planter'>, { body: number; dark: number; rim: number }> = {
  terracotta: { body: P.terracotta, dark: P.terracottaDark, rim: P.terracottaLight },
  cream: { body: P.ceramic, dark: P.ceramicDark, rim: P.ceramicLight },
  charcoal: { body: P.charcoal, dark: P.charcoalDark, rim: P.charcoalLight },
  basket: { body: P.honey, dark: P.walnut, rim: P.walnut },
};

/** Draws the pot (on a stand if asked) and returns the soil height, where foliage starts. */
function pot(m: VoxelModel, style: PotStyle): number {
  if (style === 'planter') return railPlanter(m);
  const o = (PLANT_W - POT) / 2;
  let y0 = 0;
  if (style === 'stand') {
    // A little four-legged wooden stand with a slatted top.
    for (const [x, z] of [[o - 1, o - 1], [o + POT, o - 1], [o - 1, o + POT], [o + POT, o + POT]]) m.box(x, 0, z, x, STAND_H - 1, z, P.walnutDark);
    m.box(o - 1, STAND_H - 1, o - 1, o + POT, STAND_H - 1, o + POT, (x) => (x % 2 === 0 ? P.honey : P.honeyLight));
    m.box(o - 1, 1, o - 1, o + POT, 1, o - 1, P.walnut);
    m.box(o - 1, 1, o + POT, o + POT, 1, o + POT, P.walnut);
    y0 = STAND_H;
  }
  const c = POT_COLORS[style === 'stand' ? 'cream' : style];
  const basket = style === 'basket';
  m.box(o + 1, y0, o + 1, o + POT - 2, y0, o + POT - 2, c.dark); // foot
  m.box(o, y0 + 1, o, o + POT - 1, y0 + 3, o + POT - 1, (x, y, z) =>
    basket ? ((x + y + z) % 2 === 0 ? P.honey : P.honeyLight) : y === y0 + 2 && style !== 'terracotta' ? c.dark : c.body,
  );
  m.box(o - 1, y0 + 4, o - 1, o + POT, y0 + 4, o + POT, c.rim); // rim
  m.box(o, y0 + 4, o, o + POT - 1, y0 + 4, o + POT - 1, P.potSoil);
  return y0 + 5;
}

/**
 * A small wooden planter box that hangs on the outside of the porch's front railing: plank sides with
 * a honey rim, and two iron hooks behind it (-z) that reach up and over the handrail. The railing's
 * two-voxel top sits at z 4..5, y 6, just under the hooks. Returns the soil height.
 */
function railPlanter(m: VoxelModel): number {
  const x0 = 4;
  const x1 = 13;
  const z0 = 7;
  const z1 = 11;
  m.box(x0 + 1, 0, z0 + 1, x1 - 1, 0, z1 - 1, P.walnutDark); // bottom
  m.box(x0, 1, z0, x1, 3, z1, (x, y) => (y === 2 ? P.walnut : x % 3 === 0 ? P.walnutDark : P.honey));
  m.box(x0, 4, z0, x1, 4, z1, P.honeyLight); // rim
  m.box(x0 + 1, 4, z0 + 1, x1 - 1, 4, z1 - 1, P.potSoil);
  for (const x of [x0 + 1, x1 - 1]) {
    m.box(x, 1, z0 - 1, x, 7, z0 - 1, P.charcoal); // up the back
    m.box(x, 7, z0 - 3, x, 7, z0 - 2, P.charcoal); // over the handrail
    m.box(x, 5, z0 - 4, x, 7, z0 - 4, P.charcoalDark); // and down behind it
  }
  return 5;
}

/** An empty hanging planter of soil: the placeholder for a free porch spot. */
export function emptyRailPlanter(): VoxelModel {
  const m = new VoxelModel(PLANT_W, 8, PLANT_W, { x: PLANT_W / 2, y: 0, z: PLANT_W / 2 });
  railPlanter(m);
  return m;
}

const C = PLANT_W / 2 - 0.5;
/** Soil line of a plain pot: foliage starts here (a stand lifts it by STAND_H). */
const TOP = 5;
/** Height of the soil surface inside a garden bed, in voxels. */
const BED_SOIL = 3;

const set = (m: VoxelModel, x: number, y: number, z: number, col: number) => m.set(x, Math.max(0, y), z, col);

type Rnd = () => number;

/** Leaf shades, from outline to highlight: older leaves are darker, new growth brighter. */
interface LeafTones {
  edge: number;
  body: number;
  lit: number;
  rib: number;
}
const LEAF_TONES: LeafTones[] = [
  { edge: P.leafDeep, body: P.leafDark, lit: P.leaf, rib: P.leafLight }, // old, low leaves
  { edge: P.leafDeep, body: P.leaf, lit: P.leafLight, rib: P.leafLight }, // most leaves
  { edge: P.leafDark, body: P.leafLight, lit: P.leafBright, rib: P.leafBright }, // new growth
];

interface LeafSpec {
  /** Base of the leaf (where it meets its stem). */
  x: number;
  y: number;
  z: number;
  /** Direction on the ground, in radians. */
  angle: number;
  len: number;
  /** Half-width at the widest point. */
  width: number;
  /** How far it lifts along its length, and how much the tip then droops. */
  rise: number;
  droop: number;
  tones: LeafTones;
  /** Optional recolouring for patterned leaves; return undefined to keep the shaded colour. */
  paint?: (i: number, j: number, w: number, t: number) => number | undefined;
  /** Extra voxel under the edge (a coloured underside), if given. */
  under?: number;
  /** Skip this voxel (splits, holes, tears). */
  hole?: (i: number, j: number, w: number, t: number) => boolean;
}

/**
 * An organic leaf, the way the reference sheets draw them: narrow at the stem, widest past the middle,
 * pointed; it lifts, then droops at the tip, and bends a little to one side. Each voxel is shaded: a
 * dark outline, a lighter half on the side facing the light, a lighter midrib, and the odd fleck.
 */
function organicLeaf(m: VoxelModel, l: LeafSpec, rnd: Rnd) {
  const dx = Math.cos(l.angle);
  const dz = Math.sin(l.angle);
  const bend = (rnd() - 0.5) * 0.6; // sideways curve along the leaf
  const lean = rnd() < 0.5 ? 1 : 0; // one half is a voxel narrower near the tip: asymmetry
  // The half facing the light (towards +x+z, the camera's side) is lit.
  const litSign = -dz + dx >= 0 ? 1 : -1;
  for (let i = 0; i <= l.len; i++) {
    const t = i / Math.max(1, l.len);
    const shape = Math.pow(Math.sin(Math.PI * (0.08 + 0.9 * t)), 0.8);
    const w = Math.max(0, Math.round(l.width * shape));
    const y = Math.round(l.y + l.rise * Math.sin(Math.min(1, t * 1.5) * (Math.PI / 2)) - l.droop * Math.pow(t, 2.5));
    const off = bend * i * t;
    const cx = l.x + dx * i - dz * off;
    const cz = l.z + dz * i + dx * off;
    for (let j = -w; j <= w; j++) {
      if (lean && j === w && t > 0.6) continue;
      if (l.hole?.(i, j, w, t)) continue;
      const x = cx - dz * j;
      const z = cz + dx * j;
      const edge = Math.abs(j) === w && w > 0;
      let col = edge ? l.tones.edge : j === 0 && t < 0.92 ? l.tones.rib : j * litSign > 0 ? l.tones.lit : l.tones.body;
      if (!edge && rnd() < 0.07) col = col === l.tones.lit ? l.tones.body : l.tones.lit; // flecks
      col = l.paint?.(i, j, w, t) ?? col;
      // Broad leaves droop at the edges, which gives them volume.
      const ey = edge && w >= 2 ? y - 1 : y;
      set(m, x, ey, z, col);
      if (edge && l.under !== undefined) set(m, x, ey - 1, z, l.under);
    }
  }
}

/** A stem from (x,y,z) rising `h` while leaning out along `angle` by `out` voxels, with a slight curve. */
function stem(m: VoxelModel, x: number, y: number, z: number, angle: number, h: number, out: number, col: number) {
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  for (let k = 0; k <= h; k++) {
    const t = k / Math.max(1, h);
    const o = out * Math.pow(t, 1.4);
    set(m, x + dx * o, y + k, z + dz * o, col);
  }
  const o = out;
  return { x: x + dx * o, y: y + h, z: z + dz * o };
}

/** Leaf tones for a leaf by how high/central it is: low outer leaves are older, top ones newer. */
function toneFor(level: number, rnd: Rnd): LeafTones {
  const r = level + (rnd() - 0.5) * 0.8;
  return LEAF_TONES[r < 0.6 ? 0 : r < 1.5 ? 1 : 2];
}

/** A stable seed per species and stage (names of equal length mustn't share a layout). */
function plantSeed(species: string, stage: number) {
  let h = 7;
  for (let i = 0; i < species.length; i++) h = (h * 31 + species.charCodeAt(i)) | 0;
  return Math.abs(h) + stage * 1013;
}

/** A small flower: a ring of petals in two tones around a centre, at (x,y,z). */
function flower(m: VoxelModel, x: number, y: number, z: number, petal: number, shade: number, centre: number, rnd: Rnd) {
  const petals: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [ox, oz] of petals) set(m, x + ox, y, z + oz, rnd() < 0.35 ? shade : petal);
  if (rnd() < 0.6) set(m, x + (rnd() < 0.5 ? 1 : -1), y + 1, z, petal);
  set(m, x, y, z, centre);
}

/**
 * A houseplant at a growth stage, drawn after the pixel-art houseplant sheets: overlapping,
 * irregular leaves in several greens (old leaves low and dark, new growth bright), each shaded with
 * an outline, a lit side and a midrib, plus flowers, vines and runners. Potted, it sits in a pot of
 * the given style; otherwise it grows straight from the soil, with the soil line at y = TOP (see
 * GROUND_PLANT_SINK).
 */
function plantModel(species: SpeciesId, stage: 1 | 2 | 3, style: PotStyle | null = 'terracotta'): VoxelModel {
  const m = new VoxelModel(PLANT_W, PLANT_H, PLANT_W, { x: PLANT_W / 2, y: 0, z: PLANT_W / 2 });
  const top = style ? pot(m, style) : TOP;
  const rnd = makeRng(plantSeed(species, stage));
  const s = [0.45, 0.72, 1][stage - 1];
  /** n angles around the plant, unevenly spaced. */
  const angles = (n: number, off = rnd()) =>
    Array.from({ length: n }, (_, i) => ((i + off) / n) * Math.PI * 2 + (rnd() - 0.5) * 0.9);
  const jit = (v: number, f = 0.3) => v * (1 + (rnd() - 0.5) * 2 * f);

  switch (species) {
    case 'pothos': {
      // A loose mound of small heart-shaped leaves at every angle, splashed with cream, and vines
      // trailing over the rim with leaves along them.
      const n = Math.round(9 + 16 * s);
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2;
        const d = Math.sqrt(rnd()) * (1 + 2.6 * s);
        const level = 2 * (1 - d / (1 + 2.6 * s));
        const tones = toneFor(level, rnd);
        organicLeaf(m, {
          x: C + Math.cos(a) * d * 0.6,
          y: top + Math.round(level * (0.8 + 1.4 * s)) + (rnd() < 0.3 ? 1 : 0),
          z: C + Math.sin(a) * d * 0.6,
          angle: a + (rnd() - 0.5),
          len: Math.round(jit(2 + 1.5 * s)),
          width: jit(1.1 + 0.4 * s, 0.2),
          rise: 0.5,
          droop: 1,
          tones,
          paint: (_i, j, w) => (j !== 0 && Math.abs(j) < w + 1 && rnd() < 0.16 ? P.variegated : undefined),
        }, rnd);
      }
      if (stage >= 2)
        for (const a of angles(stage === 3 ? 5 : 3)) {
          const dx = Math.cos(a);
          const dz = Math.sin(a);
          let x = C + dx * 3.2;
          let z = C + dz * 3.2;
          const len = Math.round(jit(3 + stage * 3, 0.4));
          for (let k = 0; k < len; k++) {
            x += dx * (k < 2 ? 0.6 : 0.15) + (rnd() - 0.5) * 0.5;
            z += dz * (k < 2 ? 0.6 : 0.15) + (rnd() - 0.5) * 0.5;
            const y = top + 1 - k;
            set(m, x, y, z, P.leafDark);
            // Little heart leaves along the vine, alternating sides.
            if (k % 2 === 1) {
              const side = k % 4 === 1 ? 1 : -1;
              const lx = x - dz * side;
              const lz = z + dx * side;
              const t = rnd();
              set(m, lx, y, lz, t < 0.2 ? P.variegated : t < 0.6 ? P.leaf : P.leafBright);
              set(m, lx + dx * 0.8, y, lz + dz * 0.8, P.leafDark);
              if (rnd() < 0.5) set(m, lx, y - 1, lz, P.leafDeep);
            }
          }
        }
      break;
    }
    case 'spider': {
      // Arching, striped blades of uneven length spilling outward; runners with babies when mature.
      const n = stage * 3 + 7;
      for (const a of angles(n)) {
        const inner = rnd() < 0.35;
        const len = Math.round(jit(inner ? 2 + 3 * s : 3 + 5.5 * s, 0.25));
        organicLeaf(m, {
          x: C + Math.cos(a) * 0.5,
          y: top + (inner ? 1 : 0),
          z: C + Math.sin(a) * 0.5,
          angle: a,
          len,
          width: 0.6,
          rise: jit(inner ? 3 + 3 * s : 2 + 2.5 * s),
          droop: inner ? 1 : jit(3 + 3 * s),
          tones: { edge: P.leaf, body: P.leafLight, lit: P.leafBright, rib: P.variegated },
        }, rnd);
      }
      if (stage === 3)
        for (const a of angles(3)) {
          const dx = Math.cos(a);
          const dz = Math.sin(a);
          let x = C + dx * 4;
          let z = C + dz * 4;
          for (let k = 0; k < 6; k++) {
            x += dx * 0.6;
            z += dz * 0.6;
            set(m, x, top - Math.floor(k / 2), z, P.leafDark);
          }
          const by = top - 4;
          for (const b of angles(5)) {
            organicLeaf(m, { x, y: by, z, angle: b, len: 2, width: 0.5, rise: 1.5, droop: 1, tones: LEAF_TONES[2] }, rnd);
          }
        }
      break;
    }
    case 'fern': {
      // Feathery fronds of uneven length: a midrib with leaflets that are longest mid-frond, arching
      // out and drooping at the ends; young fronds curl up in the centre.
      const fronds = stage * 3 + 5;
      for (const a of angles(fronds)) {
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        const len = Math.round(jit(4 + 5 * s, 0.3));
        const lift = jit(2.5 + 3 * s);
        const dark = rnd() < 0.25;
        for (let i = 0; i <= len; i++) {
          const t = i / len;
          const y = top + Math.round(lift * Math.sin(Math.min(1, t * 1.6) * (Math.PI / 2)) - 3 * s * Math.pow(t, 2.2));
          const x = C + dx * i;
          const z = C + dz * i;
          set(m, x, y, z, dark ? P.leafDark : P.leaf);
          // Leaflets on every other step, longest mid-frond, so each frond reads as a feather.
          const leaflet = i % 2 === 1 ? Math.round(Math.sin(Math.PI * t) * (1 + s)) : 0;
          for (let j = 1; j <= leaflet; j++)
            for (const side of [1, -1]) {
              if (rnd() < 0.12) continue;
              const col = j === leaflet ? (t > 0.6 ? P.leafBright : P.leafLight) : dark ? P.leaf : side > 0 ? P.leafLight : P.leaf;
              set(m, x - dz * j * side, y - (j === leaflet ? 1 : 0), z + dx * j * side, col);
            }
        }
      }
      // Fiddleheads: tight bright curls in the middle.
      for (const a of angles(stage)) set(m, C + Math.cos(a), top + 2 + stage, C + Math.sin(a), P.leafBright);
      m.ellipsoid(C, top + 1, C, 1 + s, 0.5 + s, 1 + s, shades([P.leaf, P.leafLight, P.leafDark]));
      break;
    }
    case 'snake': {
      // Upright sword leaves of uneven height, some leaning or twisting, banded in dark green with
      // yellow margins.
      const n = stage + 4;
      for (let b = 0; b < n; b++) {
        const a = (b / n) * Math.PI * 2 + rnd() * 0.8;
        const r = b === 0 ? 0 : 1.4 + rnd() * 1.4;
        const bx = C + Math.cos(a) * r;
        const bz = C + Math.sin(a) * r;
        const h = Math.round(jit(4 + 10 * s, 0.35));
        const lean = 0.05 + rnd() * 0.12;
        const face = a + Math.PI / 2 + (rnd() - 0.5) * 0.8; // blades face outward, roughly tangent
        const marginSide = rnd() < 0.5 ? 1 : -1;
        const fx = Math.cos(face);
        const fz = Math.sin(face);
        for (let k = 0; k < h; k++) {
          const t = k / h;
          const w = t > 0.85 ? 0 : 1;
          const x = bx + Math.cos(a) * k * lean;
          const z = bz + Math.sin(a) * k * lean;
          for (let j = -w; j <= w; j++) {
            // Wavy dark cross-bands on mid green, a thin yellow margin on one edge, a pale tip.
            const band = (k + Math.round(Math.sin(j + b) * 1.5)) % 3 === 0 ? P.pineDark : hash3(k, b, j + 3) < 0.25 ? P.leafDark : P.pineMid;
            const col = j === marginSide && t > 0.12 ? P.variegated : t > 0.92 ? P.leafLight : band;
            set(m, x + fx * j, top + k, z + fz * j, col);
          }
        }
      }
      break;
    }
    case 'monstera': {
      // Curving stems to big, drooping split leaves at different heights, deep green with a lighter
      // midrib and veins, splits and holes on mature leaves.
      const n = stage + 4;
      const as = angles(n);
      for (let i = 0; i < n; i++) {
        const a = as[i];
        // Layered: some leaves low and spreading, others high in the middle.
        const level = i / (n - 1);
        const h = Math.round(jit(2 + 5 * s, 0.25) + level * (3 + 5 * s));
        const p = stem(m, C, top, C, a, h, (2 + 2.5 * s) * (1.2 - level * 0.6), P.leafDark);
        const width = jit(2 + 2.4 * s, 0.15);
        const len = Math.round(jit(3 + 5 * s, 0.2));
        organicLeaf(m, {
          ...p,
          angle: a + (rnd() - 0.5) * 0.4,
          len,
          width,
          rise: 1,
          droop: 3 + 3 * s,
          tones: level > 0.7 ? { edge: P.leafDark, body: P.leaf, lit: P.leafBright, rib: P.leafLight } : rnd() < 0.4 ? LEAF_TONES[0] : { edge: P.leafDeep, body: P.leafDark, lit: P.leaf, rib: P.leafLight },
          paint: (ii, j) => (j !== 0 && ii % 2 === 0 && Math.abs(j) > 1 && rnd() < 0.5 ? P.leaf : undefined), // veins
          hole: (ii, j, w, t) =>
            stage === 3 && Math.abs(j) >= Math.max(1, w - 1) && t > 0.25 && t < 0.85 && (ii + Math.abs(j)) % 3 === 0,
        }, rnd);
      }
      break;
    }
    case 'lily': {
      // Peace lily: a clump of glossy, drooping pointed leaves at many heights, with white hooded
      // flowers held above on tall stalks.
      const n = stage * 3 + 5;
      for (const a of angles(n)) {
        const level = rnd() * 2;
        const p = stem(m, C + Math.cos(a) * 0.6, top, C + Math.sin(a) * 0.6, a, Math.round(jit(1 + 3 * s) + level), 1 + 1.5 * s, P.leafDark);
        organicLeaf(m, {
          ...p,
          angle: a + (rnd() - 0.5) * 0.5,
          len: Math.round(jit(3 + 4 * s, 0.25)),
          width: jit(1 + 1.1 * s, 0.2),
          rise: 1 + s,
          droop: 2 + 2 * s,
          tones: toneFor(level, rnd),
        }, rnd);
      }
      if (stage >= 2)
        for (const a of angles(stage === 3 ? 3 : 1)) {
          const fx = C + Math.cos(a) * 1.4;
          const fz = C + Math.sin(a) * 1.4;
          const fh = top + Math.round(jit(7 + 6 * s, 0.15));
          const dx = Math.cos(a);
          const dz = Math.sin(a);
          for (let y = top; y < fh; y++) set(m, fx + dx * (y - top) * 0.05, y, fz + dz * (y - top) * 0.05, P.leafDark);
          const x0 = fx + dx * (fh - top) * 0.05;
          const z0 = fz + dz * (fh - top) * 0.05;
          // A cupped white hood, shaded at the back, around a cream-yellow spike.
          for (let y = fh; y <= fh + 4; y++) {
            const w = y === fh ? 0 : y === fh + 4 ? 0 : y === fh + 3 ? 1 : 1;
            for (let o = -w; o <= w; o++) set(m, x0 - dz * o - dx * 0.6, y, z0 + dx * o - dz * 0.6, o === 0 ? P.ceramic : P.lilyWhite);
            if (y > fh && y < fh + 4) for (const o of [-1, 1]) set(m, x0 - dz * o * 1.5, y, z0 + dx * o * 1.5, P.lilyWhite);
          }
          set(m, x0, fh + 1, z0, P.flowerYellow);
          set(m, x0, fh + 2, z0, P.flowerYellow);
          set(m, x0 - dx * 0.6, fh + 5, z0 - dz * 0.6, P.lilyWhite); // the hood's tip
        }
      break;
    }
    case 'paradise': {
      // Bird of paradise: tall stalks fanning out, each with an upright paddle leaf that leans and
      // curves, tears at the edges and a pale midrib; an orange and blue crane flower when mature.
      const n = stage + 4;
      for (const a of angles(n)) {
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        const hs = Math.round(jit(2 + 5 * s, 0.35));
        const p = stem(m, C + Math.cos(a) * 0.8, top, C + Math.sin(a) * 0.8, a, hs, 2 + 2 * s, P.leafDark);
        const len = Math.round(jit(4 + 7 * s, 0.2));
        const width = jit(1 + 1.4 * s, 0.15);
        const tilt = 0.25 + rnd() * 0.3; // how far the leaf leans out as it rises
        const tones = toneFor(1 + rnd(), rnd);
        const twist = (rnd() - 0.5) * 0.8;
        for (let i = 0; i <= len; i++) {
          const t = i / len;
          const w = Math.round(width * Math.pow(Math.sin(Math.PI * (0.1 + 0.88 * t)), 0.8));
          const y = p.y + i;
          const cx = p.x + dx * i * tilt * (1 + t);
          const cz = p.z + dz * i * tilt * (1 + t);
          const px = -dz + dx * twist * t;
          const pz = dx + dz * twist * t;
          for (let j = -w; j <= w; j++) {
            if (Math.abs(j) === w && w > 1 && rnd() < 0.22) continue; // torn edge
            const col = j === 0 ? tones.rib : Math.abs(j) === w ? tones.edge : j > 0 ? tones.lit : tones.body;
            set(m, cx + px * j, y, cz + pz * j, col);
          }
        }
      }
      if (stage === 3) {
        const a = rnd() * Math.PI * 2;
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        const fx = C + dx;
        const fz = C + dz;
        const fh = top + 12;
        for (let y = top; y < fh; y++) set(m, fx, y, fz, P.leafDark);
        for (let k = 0; k < 5; k++) set(m, fx + dx * k, fh - (k > 3 ? 1 : 0), fz + dz * k, k === 4 ? P.calatheaPurple : P.leafDark); // beak
        for (let k = 0; k < 4; k++) {
          set(m, fx + dx * (k + 1), fh + 1 + Math.min(k, 2), fz + dz * (k + 1), P.flowerOrange); // crest
          if (k < 3) set(m, fx + dx * (k + 1) - dz, fh + 1 + k, fz + dz * (k + 1) + dx, k === 2 ? P.flowerYellow : P.flowerOrange);
        }
        set(m, fx + dx * 2 + dz, fh + 1, fz + dz * 2 - dx, P.flowerBlue);
        set(m, fx + dx * 3 + dz, fh + 1, fz + dz * 3 - dx, P.flowerBlue);
      }
      break;
    }
    case 'calathea': {
      // Painted calathea: broad, oval leaves on stems at uneven heights, feathered light and dark
      // green, a pink midrib fading out, and plum undersides showing at the edges.
      const n = stage * 2 + 6;
      for (const a of angles(n)) {
        const level = rnd() * 2;
        const p = stem(m, C, top, C, a, Math.round(jit(1 + 2 * s) + level), 1 + s, P.leafDark);
        const len = Math.round(jit(3 + 4 * s, 0.2));
        organicLeaf(m, {
          ...p,
          angle: a + (rnd() - 0.5) * 0.4,
          len,
          width: jit(1.3 + 1.5 * s, 0.15),
          rise: 1 + s,
          droop: 1.5 + s,
          tones: { edge: P.leafDark, body: P.leafDeep, lit: P.leafDark, rib: P.calatheaPink },
          under: P.calatheaPurple,
          paint: (i, j, w, t) => {
            if (j === 0) return t < 0.6 ? P.calatheaPink : P.leafLight;
            // Feathered bands slanting out from the midrib.
            if (Math.abs(j) < w && (i + Math.abs(j)) % 3 === 0) return t < 0.8 ? P.leafLight : P.leaf;
            return undefined;
          },
        }, rnd);
      }
      break;
    }
    case 'cactus': {
      // A ribbed column, leaning a touch, with white spines, an irregular arm or two, a pup at the
      // base, and a pink flower when mature.
      const h = Math.round(jit(4 + 9 * s, 0.15));
      const r = 1.4 + 1.1 * s;
      const leanX = (rnd() - 0.5) * 0.12;
      const column = (cx: number, cz: number, y0: number, y1: number, rad: number, lx = 0) => {
        for (let y = y0; y <= y1; y++) {
          const dome = y1 - y < 2 ? (y1 - y + 1) / 3 : 1;
          const rr = rad * Math.sqrt(dome);
          const ox0 = (y - y0) * lx;
          for (let ox = -Math.ceil(rr); ox <= Math.ceil(rr); ox++)
            for (let oz = -Math.ceil(rr); oz <= Math.ceil(rr); oz++) {
              const d = Math.hypot(ox, oz);
              if (d > rr + 0.2) continue;
              const rib = Math.round(((Math.atan2(oz, ox) + Math.PI) / (Math.PI * 2)) * 8) % 2;
              const surface = d > rr - 1;
              let col: number = rib ? P.cactusDark : ox + oz > 0 ? P.cactusLight : P.cactus;
              if (surface && rib && hash3(y, ox + 9, oz + 9) < 0.22) col = P.spine; // areoles, scattered
              if (y === y1) col = P.cactusLight;
              set(m, cx + ox + ox0, y, cz + oz, col);
            }
        }
      };
      column(C, C, top, top + h, r, leanX);
      const arms = stage === 3 ? 2 : stage === 2 ? 1 : 0;
      for (let k = 0; k < arms; k++) {
        const a = rnd() * Math.PI * 2;
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        const ay = top + Math.round(h * (0.35 + rnd() * 0.25));
        const reach = r + 1.5;
        for (let q = 0; q <= Math.ceil(reach); q++) set(m, C + dx * q, ay, C + dz * q, P.cactus); // elbow
        column(C + dx * reach, C + dz * reach, ay, ay + Math.round(jit(2 + 3 * s)), 1);
      }
      if (stage >= 2) {
        const a = rnd() * Math.PI * 2;
        column(C + Math.cos(a) * (r + 1.5), C + Math.sin(a) * (r + 1.5), top, top + 2, 0.9); // a pup
      }
      if (stage === 3) {
        const fy = top + h + 1;
        const fx = C + h * leanX;
        flower(m, fx, fy, C, P.flowerPink, P.calatheaPink, P.flowerYellow, rnd);
        set(m, fx, fy + 1, C, P.flowerPink);
      }
      break;
    }
    case 'lavender': {
      // Lavender: a low, uneven cushion of grey-green leaves and many thin stems at different heights
      // and angles, topped with purple spikes and loose buds.
      for (let k = 0; k < 8 + 6 * s; k++) {
        const a = rnd() * Math.PI * 2;
        const d = rnd() * (1.5 + 1.5 * s);
        organicLeaf(m, {
          x: C + Math.cos(a) * d * 0.5,
          y: top + (rnd() < 0.4 ? 1 : 0),
          z: C + Math.sin(a) * d * 0.5,
          angle: a,
          len: Math.round(jit(1.5 + 1.5 * s)),
          width: 0.5,
          rise: 1,
          droop: 1,
          tones: { edge: P.sage, body: P.sage, lit: P.leafLight, rib: P.leafLight },
        }, rnd);
      }
      const stems = stage * 4 + 7;
      for (let n = 0; n < stems; n++) {
        const a = rnd() * Math.PI * 2;
        const d = 0.5 + rnd() * (1 + 1.5 * s);
        const bx = C + Math.cos(a) * d;
        const bz = C + Math.sin(a) * d;
        const h = Math.round(4 + 9 * s + rnd() * 4);
        const lean = 0.18 + rnd() * 0.22; // fanning out
        const spike = stage === 1 ? 0 : Math.round(2 + 2 * s + rnd() * 2);
        for (let k = 0; k <= h; k++) {
          const x = bx + Math.cos(a) * k * lean;
          const z = bz + Math.sin(a) * k * lean;
          const inSpike = k > h - spike;
          if (!inSpike && k > 2 && rnd() < 0.35) continue; // thin, wiry stems: gaps read as fine lines
          set(m, x, top + k, z, inSpike ? (rnd() < 0.5 ? P.lavender : P.lavenderDark) : k < 3 ? P.sage : P.leafDark);
          if (inSpike && rnd() < 0.55) set(m, x + (rnd() < 0.5 ? 1 : -1) * 0.6, top + k, z + (rnd() - 0.5), P.lavender); // buds
        }
      }
      break;
    }
    case 'begonia': {
      // Ruby begonia: lopsided, wing-shaped leaves at uneven heights, dark and silver-speckled with red
      // undersides, and clusters of small red flowers held above them on red stems.
      const n = stage * 2 + 6;
      for (const a of angles(n)) {
        const level = rnd() * 2;
        const p = stem(m, C, top, C, a, Math.round(level + 1), 1 + s, P.flowerRed);
        organicLeaf(m, {
          ...p,
          angle: a + (rnd() - 0.5) * 0.6,
          len: Math.round(jit(2 + 3.5 * s, 0.25)),
          width: jit(1 + 1.3 * s, 0.2),
          rise: 1,
          droop: 1 + s,
          tones: { edge: P.leafDeep, body: P.leafDeep, lit: P.leafDark, rib: P.leafDark },
          under: P.flowerRed,
          paint: (_i, j, w) => (j !== 0 && Math.abs(j) < w && rnd() < 0.18 ? P.flowerWhite : undefined), // silver spots
        }, rnd);
      }
      if (stage >= 2)
        for (const a of angles(stage === 3 ? 5 : 2)) {
          const d = 1 + s + rnd() * 1.5;
          const fh = top + Math.round(jit(4 + 3 * s, 0.2));
          const dx = Math.cos(a);
          const dz = Math.sin(a);
          for (let y = top + 1; y < fh; y++) set(m, C + dx * d * ((y - top) / (fh - top)), y, C + dz * d * ((y - top) / (fh - top)), P.flowerRed);
          flower(m, C + dx * d, fh, C + dz * d, P.flowerRed, P.flowerPink, P.flowerYellow, rnd);
          if (rnd() < 0.6) flower(m, C + dx * d + dz * 1.5, fh - 1, C + dz * d - dx * 1.5, P.flowerRed, P.flowerPink, P.flowerYellow, rnd);
        }
      break;
    }
  }
  return m;
}

const plantCache = new Map<string, VoxelModel>();

/** A potted plant at a growth stage, in a pot of the given style (cached; models are shared by key). */
export function pottedPlant(species: SpeciesId, stage: 1 | 2 | 3, style: PotStyle = 'terracotta'): VoxelModel {
  const key = `${species}:${stage}:${style}`;
  let m = plantCache.get(key);
  if (!m) {
    m = plantModel(species, stage, style);
    plantCache.set(key, m);
  }
  return m;
}

/** A plant growing in a garden bed (cached like potted ones). */
export function groundPlant(species: SpeciesId, stage: 1 | 2 | 3): VoxelModel {
  const key = `ground:${species}:${stage}`;
  let m = plantCache.get(key);
  if (!m) {
    m = plantModel(species, stage, null);
    plantCache.set(key, m);
  }
  return m;
}

/** How far to lower a ground plant (voxels) so its soil line meets a bed's soil. */
export const GROUND_PLANT_SINK = TOP - BED_SOIL;

// ---- Garden field --------------------------------------------------------------------------

const FIELD_W = Math.round(FIELD.halfX * 32);
const FIELD_D = Math.round(FIELD.halfZ * 32);

/**
 * A low rope fence around the garden field: wooden posts at the corners and halfway along each
 * side, with rope strung between them. Only the fence: the ground inside is the terrain's own dirt.
 */
export function fieldFence(): VoxelModel {
  const m = new VoxelModel(FIELD_W, 8, FIELD_D);
  const xs = [0, Math.floor(FIELD_W / 2), FIELD_W - 1];
  const zs = [0, Math.floor(FIELD_D / 2), FIELD_D - 1];
  for (const x of xs)
    for (const z of zs) if (x !== xs[1] || z !== zs[1]) if (x === 0 || x === FIELD_W - 1 || z === 0 || z === FIELD_D - 1) m.box(x, 0, z, x, 7, z, P.walnut);
  // Rope between the posts, sagging a voxel midway along each span.
  const rope = (t: number, span: number) => (Math.abs(t - span / 2) < span / 4 ? 5 : 6);
  for (let x = 1; x < FIELD_W - 1; x++) {
    if (xs.includes(x)) continue;
    const y = rope(x % (FIELD_W / 2), FIELD_W / 2);
    m.set(x, y, 0, P.honeyLight);
    m.set(x, y, FIELD_D - 1, P.honeyLight);
  }
  for (let z = 1; z < FIELD_D - 1; z++) {
    if (zs.includes(z)) continue;
    const y = rope(z % (FIELD_D / 2), FIELD_D / 2);
    m.set(0, y, z, P.honeyLight);
    m.set(FIELD_W - 1, y, z, P.honeyLight);
  }
  return m;
}

/** A raised bed edged with reclaimed boards, filled with dark soil. */
export function fieldBed(): VoxelModel {
  const n = 9;
  const m = new VoxelModel(n, BED_SOIL + 1, n);
  for (let y = 0; y <= BED_SOIL - 1; y++) {
    const col = y === BED_SOIL - 1 ? P.honey : P.walnut;
    m.box(0, y, 0, n - 1, y, 0, col);
    m.box(0, y, n - 1, n - 1, y, n - 1, col);
    m.box(0, y, 0, 0, y, n - 1, col);
    m.box(n - 1, y, 0, n - 1, y, n - 1, col);
  }
  m.box(1, 0, 1, n - 2, BED_SOIL - 1, n - 2, P.potSoil);
  return m;
}

// ---- Hand tools: origin at the grip, handle hanging down, head forward (+z). --------------------

const TOOL = { handle: 0x8a5a31, grip: 0x5a3a22, steel: 0xa9acb0, edge: 0xe2e4e6, line: 0xe8e2d0, reel: 0x3a3d45, cork: 0xc79a62 };

export function hammerTool(): VoxelModel {
  const m = new VoxelModel(1, 9, 5, { x: 0.5, y: 8, z: 1.5 });
  m.box(0, 2, 1, 0, 8, 1, TOOL.handle);
  m.box(0, 0, 0, 0, 2, 4, TOOL.steel);
  m.box(0, 0, 4, 0, 2, 4, TOOL.edge);
  return m;
}

/**
 * Pickaxe: the grip is at the top (the pivot) and the head at the far end (y = 0). The head is a
 * shallow arch, furthest from the hand in the middle, with both pointed tips curving back toward the
 * grip, like a real pick.
 */
export function pickaxeTool(): VoxelModel {
  const m = new VoxelModel(1, 12, 11, { x: 0.5, y: 11, z: 5.5 });
  m.box(0, 2, 5, 0, 11, 5, (_x, y) => (y >= 9 ? TOOL.grip : TOOL.handle)); // handle, wrapped at the grip
  m.box(0, 0, 4, 0, 1, 6, TOOL.steel); // eye around the handle's end
  m.box(0, 1, 2, 0, 1, 8, TOOL.steel); // the arch's crown
  m.set(0, 2, 1, TOOL.steel);
  m.set(0, 2, 9, TOOL.steel);
  m.set(0, 3, 0, TOOL.edge); // tips, curving back toward the grip
  m.set(0, 3, 10, TOOL.edge);
  return m;
}

/** Long rod: the tip is at y = 0, away from the grip; held at right angles to the arm, it points out forward. */
export function rodTool(): VoxelModel {
  const m = new VoxelModel(2, 22, 2, { x: 0.5, y: 18, z: 0.5 });
  m.box(0, 0, 0, 0, 15, 0, TOOL.handle);
  m.box(0, 16, 0, 0, 21, 0, TOOL.cork);
  m.box(1, 16, 0, 1, 17, 1, TOOL.reel);
  return m;
}

/** Where the rod tip sits relative to the grip, in voxels (matches rodTool's pivot). */
export const ROD_TIP = { x: 0, y: -18, z: 0 };
