import { PALETTE as P } from '../palette';
import { VoxelGrid, VoxelModel } from '../VoxelModel';
import { hash3, makeRng, valueNoise2 } from '../rng';
import { SPIRE_HOUSE, SPIRE_STEPS_TIP, type SpireStageId } from '@/config/spireHouse';

/*
 * The spire house, after the concept model in context/environment/Spire House Voxel.html: a stone
 * terrace with front steps and parapets; a tall square stone tower with an overhanging timber gallery,
 * a flared slate spire and four little turrets; a stone left wing with a jettied timber storey under a
 * steep, mossy gable; an arched entrance porch with lamps; and a right wing with a jettied timber
 * storey, a balcony and a big front gable, joined to the tower by a side roof and a slender turret,
 * with two chimneys.
 *
 * It's built the way the concept model is (boxes, gables, spires, beams and windows placed in the
 * model's own units), then each piece is rasterised into 1/16-tile voxels, eight to a model unit (half a tile). Where
 * two pieces share a voxel, the higher priority wins, as in the concept model: lamps over glass over
 * window frames over beams and iron over timber over stone.
 *
 * Every voxel belongs to a build stage (config/spireHouse.ts). The ruins the player finds are the
 * lower, broken-off part of the stone stages: those voxels are weathered and mossy, and always there,
 * so each stage rebuilds on top of the old stone. The rubble, fallen beams and weeds lying in the
 * ruins are a separate model, cleared away by the first stage.
 */

/** Voxels per model unit: 1/16-tile voxels, like every prop and character, at the configured scale. */
export const VPU = Math.round(SPIRE_HOUSE.scale * 16);
/** Extent of the grid, in model units. A foundation reaches a unit below the ground. */
const MIN = { x: -16, y: -1, z: -7 };
const MAX = { x: 16, y: 42, z: 12.5 };
const SX = (MAX.x - MIN.x) * VPU;
const SY = (MAX.y - MIN.y) * VPU;
const SZ = (MAX.z - MIN.z) * VPU;
/** The model's origin, in voxels: the middle of the terrace at ground level. */
export const SPIRE_PIVOT = { x: -MIN.x * VPU, y: -MIN.y * VPU, z: -MIN.z * VPU };

/**
 * Rise of each front step, in model units: two voxels (1/8 tile), so every step is the same height
 * and the lowest stands clear of the grass.
 */
const STEP_RISE = 2 / VPU;
const { count: STEPS, depth: STEP_DEPTH } = SPIRE_HOUSE.steps;
/** Top of the terrace, in model units: a step's rise above the top step. */
const Y = (STEPS + 1) * STEP_RISE;
/** Where the front steps start (the terrace's front edge) and end, in model z. */
const STEPS_FROM = SPIRE_HOUSE.terrace.maxZ;
const STEPS_TIP = SPIRE_STEPS_TIP;

const STAGES = SPIRE_HOUSE.stages.map((s) => s.id) as SpireStageId[];
const S = Object.fromEntries(STAGES.map((id, i) => [id, i])) as Record<SpireStageId, number>;

/** Part tags: a build stage's solid voxels, its glowing glass, and the ruins. */
export const partTag = (stage: number, glow: boolean) => stage * 2 + (glow ? 1 : 0);
export const RUIN_TAG = 250;

type Mat = 'stone' | 'tower' | 'plinth' | 'slate' | 'moss' | 'wood' | 'dark' | 'glass' | 'lamp' | 'iron' | 'brick' | 'green';

/** Which piece wins a shared voxel (as in the concept model). */
const PRIO: Record<Mat, number> = { lamp: 6, glass: 5, iron: 3, dark: 2, wood: 2, brick: 2, green: 2, stone: 1, tower: 1, plinth: 1, slate: 1, moss: 1 };
/** Stone the ruins are made of. */
const STONY = new Set<Mat>(['stone', 'tower', 'plinth']);

// ---- Colours ---------------------------------------------------------------------------------------

/** A per-voxel hash taken over 2×2×2 blocks: speckles stay fine, but the mesher can merge them. */
const speck = (i: number, j: number, k: number, salt = 0) => hash3(i >> 1, (j >> 1) + salt * 131, k >> 1);

/** Ashlar courses three voxels high, blocks five to eight long, with darker mortar lines. */
function ashlar(colors: readonly number[], mortar: number) {
  return (i: number, j: number, k: number) => {
    const course = Math.floor(j / 3);
    const run = i + k + course * 5;
    const len = 5 + Math.floor(hash3(course, 7, 3) * 4);
    if (j % 3 === 2 || run % len === 0) return mortar;
    return colors[Math.floor(hash3(Math.floor(run / len), course, 11) * colors.length)];
  };
}
const STAIN = 0xb2a37a;
const PAINT: Record<Mat, (i: number, j: number, k: number) => number> = {
  stone: ashlar([P.stone, P.stoneLight, P.stone, P.stonePale], P.stoneDark),
  tower: (i, j, k) => (valueNoise2((i + k) * 0.12, j * 0.12, 4) > 0.72 ? STAIN : ashlar([P.stonePale, P.stoneLight, P.stoneLight, P.stone], P.stone)(i, j, k)),
  plinth: ashlar([P.stone, P.stoneDark, P.stoneDeep], P.stoneDeep),
  slate: (i, j, k) => {
    const row = Math.floor(j / 2);
    if (j % 2 === 1 && speck(i, row * 2, k) < 0.5) return P.slateDark;
    return [P.slate, P.slateLight, P.slate][Math.floor(hash3(Math.floor((i + k + row * 3) / 4), row, 5) * 3)];
  },
  moss: (i, j, k) => (valueNoise2((i + k) * 0.11, j * 0.16, 21) > 0.62 ? (speck(i, j, k) < 0.4 ? P.mossDark : P.moss) : PAINT.slate(i, j, k)),
  wood: (i, j, k) => ((i + k) % 5 === 0 ? P.walnut : hash3(Math.floor((i + k) / 5), 9, j >> 3) < 0.35 ? P.honeyLight : P.honey),
  dark: (i, j, k) => (speck(i, j, k) < 0.3 ? P.walnutDark : P.walnut),
  glass: () => 0x3a5568,
  lamp: () => 0xffd9a0,
  iron: (i, j, k) => (speck(i, j, k) < 0.3 ? P.charcoalDark : P.charcoal),
  brick: (i, j) => (j % 2 === 1 ? P.terracottaDark : hash3(i >> 1, j, 3) < 0.5 ? P.terracotta : P.terracottaDark),
  green: (i, j, k) => (speck(i, j, k) < 0.4 ? P.bushDark : P.bush),
};

// ---- Placing pieces ------------------------------------------------------------------------------

/** Where a piece is: a rotation (row-major 3×3) and a translation, from its own space into the model's. */
interface Frame {
  r: number[];
  t: [number, number, number];
}
const ROOT: Frame = { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] };

function rot(rx: number, ry: number, rz: number) {
  // Same order as three.js' default Euler: Rx · Ry · Rz.
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  const X = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  const Yr = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
  const Z = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  return mul(mul(X, Yr), Z);
}
function mul(a: number[], b: number[]) {
  const o = new Array<number>(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return o;
}
/** A child frame at (x,y,z) in the parent, turned by rx, ry, rz. */
function child(p: Frame, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): Frame {
  const r = p.r;
  return {
    r: mul(r, rot(rx, ry, rz)),
    t: [p.t[0] + r[0] * x + r[1] * y + r[2] * z, p.t[1] + r[3] * x + r[4] * y + r[5] * z, p.t[2] + r[6] * x + r[7] * y + r[8] * z],
  };
}

/** Pieces thinner than this (model units) are thickened to it, so they always cover a row of voxels. */
const MIN_HALF = 0.52 / VPU;

/** Set in `prio` on stone that can be part of the ruins. */
const STONY_BIT = 0x80;

/**
 * Where pieces are rasterised: a colour grid, plus each voxel's priority (with STONY_BIT on stone)
 * and part. `sy`: how many voxels high, from the bottom of the full grid (the rubble needs few).
 */
class Canvas {
  readonly grid: VoxelGrid;
  readonly prio: Uint8Array;
  readonly tag: Uint8Array;
  stage = 0;

  constructor(readonly sy = SY) {
    this.grid = new VoxelGrid(SX, sy, SZ);
    this.prio = new Uint8Array(SX * sy * SZ);
    this.tag = new Uint8Array(SX * sy * SZ);
  }

  /**
   * Fills every voxel whose centre is inside a piece: `inside` is tested in the piece's own space,
   * within the local box `lo`..`hi`.
   */
  fill(f: Frame, lo: number[], hi: number[], inside: (x: number, y: number, z: number) => boolean, mat: Mat, prio = PRIO[mat], stage = this.stage) {
    const r = f.r;
    let a = [Infinity, Infinity, Infinity];
    let b = [-Infinity, -Infinity, -Infinity];
    for (let c = 0; c < 8; c++) {
      const l = [c & 1 ? hi[0] : lo[0], c & 2 ? hi[1] : lo[1], c & 4 ? hi[2] : lo[2]];
      for (let d = 0; d < 3; d++) {
        const v = f.t[d] + r[d * 3] * l[0] + r[d * 3 + 1] * l[1] + r[d * 3 + 2] * l[2];
        a[d] = Math.min(a[d], v);
        b[d] = Math.max(b[d], v);
      }
    }
    a = [Math.floor((a[0] - MIN.x) * VPU), Math.floor((a[1] - MIN.y) * VPU), Math.floor((a[2] - MIN.z) * VPU)];
    b = [Math.ceil((b[0] - MIN.x) * VPU), Math.ceil((b[1] - MIN.y) * VPU), Math.ceil((b[2] - MIN.z) * VPU)];
    const paint = PAINT[mat];
    const glow = mat === 'glass' || mat === 'lamp';
    const tag = partTag(stage, glow);
    const stony = STONY.has(mat) ? STONY_BIT : 0;
    for (let j = Math.max(0, a[1]); j < Math.min(this.sy, b[1]); j++)
      for (let k = Math.max(0, a[2]); k < Math.min(SZ, b[2]); k++)
        for (let i = Math.max(0, a[0]); i < Math.min(SX, b[0]); i++) {
          const px = MIN.x + (i + 0.5) / VPU - f.t[0];
          const py = MIN.y + (j + 0.5) / VPU - f.t[1];
          const pz = MIN.z + (k + 0.5) / VPU - f.t[2];
          // Into the piece's space (the rotation's transpose is its inverse).
          const lx = r[0] * px + r[3] * py + r[6] * pz;
          const ly = r[1] * px + r[4] * py + r[7] * pz;
          const lz = r[2] * px + r[5] * py + r[8] * pz;
          if (!inside(lx, ly, lz)) continue;
          const idx = this.grid.index(i, j, k);
          if (this.grid.data[idx] && (this.prio[idx] & ~STONY_BIT) >= prio) continue;
          this.grid.set(i, j, k, paint(i, j, k));
          this.prio[idx] = prio | stony;
          this.tag[idx] = tag;
        }
  }
}

// ---- Shapes --------------------------------------------------------------------------------------

const half = (v: number) => Math.max(v / 2, MIN_HALF);

/** A box centred on (x,y,z) in `f`. `shell`: hollow, with walls that thick (open top and bottom). */
function cbox(c: Canvas, f: Frame, w: number, h: number, d: number, mat: Mat, x: number, y: number, z: number, o: { rx?: number; rz?: number; ry?: number; shell?: number; prio?: number } = {}) {
  const g = child(f, x, y, z, o.ry ?? 0, o.rx ?? 0, o.rz ?? 0);
  const [hx, hy, hz] = [half(w), half(h), half(d)];
  const t = o.shell;
  c.fill(
    g,
    [-hx, -hy, -hz],
    [hx, hy, hz],
    (lx, ly, lz) => Math.abs(lx) <= hx && Math.abs(ly) <= hy && Math.abs(lz) <= hz && (!t || Math.abs(lx) > hx - t || Math.abs(lz) > hz - t),
    mat,
    o.prio,
  );
}
/** A box with its bottom at y (the concept model's `box`). */
function box(c: Canvas, f: Frame, w: number, h: number, d: number, mat: Mat, x: number, y: number, z: number, o: Parameters<typeof cbox>[9] = {}) {
  cbox(c, f, w, h, d, mat, x, y + h / 2, z, o);
}
/** A beam from (x1,y1) to (x2,y2) on a face's plane, standing out to z. */
function beam(c: Canvas, f: Frame, x1: number, y1: number, x2: number, y2: number, z = 0.12, t = 0.26, mat: Mat = 'dark', prio = 3) {
  const L = Math.hypot(x2 - x1, y2 - y1);
  cbox(c, f, L + t, t, 0.22, mat, (x1 + x2) / 2, (y1 + y2) / 2, z, { rz: Math.atan2(y2 - y1, x2 - x1), prio });
}
interface Arch {
  w: number;
  h: number;
  round: boolean;
  y0: number;
}
const arch = (w: number, h: number, round: boolean, y0 = 0): Arch => ({ w, h, round, y0 });
function inArch(a: Arch, x: number, y: number) {
  if (y < a.y0 || Math.abs(x) > a.w / 2) return false;
  if (!a.round) return y <= a.y0 + a.h;
  const cy = a.y0 + a.h - a.w / 2;
  return y <= cy || x * x + (y - cy) ** 2 <= (a.w / 2) ** 2;
}
/** An arch-shaped piece from z0 to z1, less an optional hole. */
function archSlab(c: Canvas, f: Frame, outer: Arch, hole: Arch | null, z0: number, z1: number, mat: Mat, prio = PRIO[mat]) {
  const zc = (z0 + z1) / 2;
  const hz = half(z1 - z0);
  c.fill(
    f,
    [-outer.w / 2, outer.y0, zc - hz],
    [outer.w / 2, outer.y0 + outer.h, zc + hz],
    (x, y, z) => Math.abs(z - zc) <= hz && inArch(outer, x, y) && !(hole && inArch(hole, x, y)),
    mat,
    prio,
  );
}
/** A window on a face (bottom centre at x,y): a frame standing proud of the wall, and glass set into it. */
function win(c: Canvas, f: Frame, x: number, y: number, w: number, h: number, o: { round?: boolean; fm?: Mat; mull?: boolean; z?: number } = {}) {
  const { round = false, fm = 'wood', mull = true, z = 0 } = o;
  const keep = c.stage;
  // Glass and frames go in with the windows, or with whatever they're part of if that comes later.
  c.stage = Math.max(keep, S.windows);
  const g = child(f, x, y, z);
  archSlab(c, g, arch(w + 0.36, h + 0.36, round, -0.18), arch(w, h, round), -0.1, 0.3, fm, 4);
  archSlab(c, g, arch(w, h, round), null, -0.3, 0.05, 'glass');
  if (mull) {
    beam(c, g, 0, 0, 0, h - (round ? w * 0.1 : 0), 0.12, 0.08, fm, 6);
    beam(c, g, -w / 2, h * 0.55, w / 2, h * 0.55, 0.12, 0.08, fm, 6);
  }
  c.stage = keep;
}
/** A triangular prism: the gable's end walls and loft, ridge along z. */
function prism(c: Canvas, f: Frame, w: number, h: number, d: number, mat: Mat) {
  const hz = half(d);
  c.fill(f, [-w / 2, 0, -hz], [w / 2, h, hz], (x, y, z) => Math.abs(z) <= hz && y >= 0 && Math.abs(x) <= (w / 2) * (1 - y / h), mat);
}
/** A gable roof (ridge along local z, end faces at ±d/2), its origin at eave level in the middle. */
function gable(
  c: Canvas,
  par: Frame,
  o: { x: number; y: number; z: number; w: number; h: number; d: number; oh?: number; ry?: number; roof?: Mat; face?: Mat; barge?: boolean; finial?: boolean },
) {
  const { w, h, d, oh = 0.7, roof = 'slate', face = 'wood', barge = true, finial = true } = o;
  const g = child(par, o.x, o.y, o.z, o.ry ?? 0);
  prism(c, g, w, h, d, face);
  const a = w / 2;
  const ang = Math.atan2(h, a);
  const L = Math.hypot(a, h) + oh;
  const t = 0.3;
  const D = d + oh * 1.4;
  for (const sg of [-1, 1]) {
    const cx = sg * Math.cos(ang) * (L / 2 - 0.1);
    const cy = h - Math.sin(ang) * (L / 2 - 0.1);
    cbox(c, g, L, t, D, roof, cx + (sg * Math.sin(ang) * t) / 2, cy + (Math.cos(ang) * t) / 2, 0, { rz: -sg * ang });
    if (barge) for (const fz of [1, -1]) cbox(c, g, L, 0.55, 0.24, 'wood', cx, cy - 0.05, (fz * D) / 2, { rz: -sg * ang });
  }
  cbox(c, g, 0.4, 0.3, D, 'iron', 0, h + 0.3, 0);
  if (finial) spike(c, g, 0, h + 0.3, D / 2 - 0.1, 1.6);
  return { frame: g, D };
}
/** A tapered cylinder standing on y (radius rb at the bottom, rt at the top). */
function cylinder(c: Canvas, f: Frame, rt: number, rb: number, h: number, mat: Mat, x: number, y: number, z: number) {
  const g = child(f, x, y, z);
  const R = Math.max(rt, rb, MIN_HALF);
  c.fill(g, [-R, 0, -R], [R, h, R], (lx, ly, lz) => ly >= 0 && ly <= Math.max(h, 0.26) && Math.hypot(lx, lz) <= Math.max(rb + (rt - rb) * (ly / h), MIN_HALF), mat);
}
function ball(c: Canvas, f: Frame, r: number, mat: Mat, x: number, y: number, z: number, sy = 1) {
  const g = child(f, x, y, z);
  const R = Math.max(r, MIN_HALF);
  c.fill(g, [-R, -R * sy, -R], [R, R * sy, R], (lx, ly, lz) => lx * lx + (ly / sy) ** 2 + lz * lz <= R * R, mat);
}
function spike(c: Canvas, f: Frame, x: number, y: number, z: number, h: number) {
  cylinder(c, f, 0.04, 0.09, h, 'iron', x, y, z);
  ball(c, f, 0.14, 'iron', x, y + h * 0.35, z);
}
/** A square spire (base width bw), with an optional flared skirt below its base. */
function pyramid(c: Canvas, f: Frame, x: number, y: number, z: number, bw: number, h: number, mat: Mat = 'slate', flare = 0) {
  const g = child(f, x, y, z);
  const b = bw / 2;
  c.fill(g, [-b, 0, -b], [b, h, b], (lx, ly, lz) => ly >= 0 && ly <= h && Math.max(Math.abs(lx), Math.abs(lz)) <= b * (1 - ly / h), mat);
  if (flare) {
    const B = b + flare;
    c.fill(g, [-B, -1, -B], [B, 0, B], (lx, ly, lz) => ly >= -1 && ly <= 0 && Math.max(Math.abs(lx), Math.abs(lz)) <= b + flare * -ly, mat);
  }
}
function cone(c: Canvas, f: Frame, x: number, y: number, z: number, r: number, h: number, mat: Mat = 'slate') {
  cylinder(c, f, 0, r, h, mat, x, y, z);
  spike(c, f, x, y + h - 0.1, z, 1.8);
}
function turret(c: Canvas, f: Frame, x: number, y: number, z: number, r: number, ch: number, sh: number) {
  cylinder(c, f, r, r * 0.85, ch, 'wood', x, y, z);
  cylinder(c, f, r + 0.12, r + 0.12, 0.2, 'dark', x, y + ch - 0.1, z);
  cone(c, f, x, y + ch + 0.1, z, r + 0.25, sh);
}
/** Half-timbering on a face: rails top and bottom, posts every `step`, braces in the end bays. */
function timber(c: Canvas, f: Frame, w: number, y0: number, y1: number, step = 1.6) {
  beam(c, f, -w / 2, y0, w / 2, y0);
  beam(c, f, -w / 2, y1, w / 2, y1);
  const n = Math.max(1, Math.round(w / step));
  for (let i = 0; i <= n; i++) {
    const px = -w / 2 + (i * w) / n;
    beam(c, f, px, y0, px, y1);
  }
  const s = w / n;
  beam(c, f, -w / 2, y0, -w / 2 + s, y1, 0.1);
  beam(c, f, w / 2, y0, w / 2 - s, y1, 0.1);
}

// ---- The house -----------------------------------------------------------------------------------

/** Where lights go at night, in model units. */
export interface SpireLights {
  /** The two lamps either side of the front door. */
  lamps: [number, number, number][];
  /** Warm light spilling from the front door. */
  door: [number, number, number];
}

/** The tower's footprint and the gallery, in model units (the interior follows them too). */
export const TOWER = { x: -0.6, z: -1.5, w: 6.2, top: 23, gallery: 7.8 };

function house(c: Canvas): SpireLights {
  const H = ROOT;
  const { x: TX, z: TZ, w: TW, top: TH } = TOWER;

  // Terrace, steps, parapets, planters.
  c.stage = S.terrace;
  const tr = SPIRE_HOUSE.terrace;
  box(c, H, tr.maxX - tr.minX, Y - MIN.y, tr.maxZ - tr.minZ, 'plinth', (tr.minX + tr.maxX) / 2, MIN.y, (tr.minZ + tr.maxZ) / 2);
  // The front steps: each tread a step lower, the lowest one a step above the ground.
  for (let i = 0; i < STEPS; i++)
    box(c, H, 6.4, Y - (i + 1) * STEP_RISE - MIN.y, STEP_DEPTH, 'plinth', 0, MIN.y, STEPS_FROM + (i + 0.5) * STEP_DEPTH);
  for (const sx of [-1, 1]) {
    box(c, H, 10.8, 0.75, 0.7, 'plinth', sx * 8.9, Y, 8.6);
    box(c, H, 11.2, 0.18, 0.95, 'stone', sx * 8.9, Y + 0.75, 8.6);
    for (const px of [3.6, 8.9, 14.2]) {
      box(c, H, 1.1, 1.2, 1.1, 'stone', sx * px, Y, 8.6);
      box(c, H, 1.3, 0.2, 1.3, 'plinth', sx * px, Y + 1.2, 8.6);
    }
    // Planters either side of the steps.
    // Planters and low cheek walls either side of the steps, ending with them (not out on the grass).
    box(c, H, 1.6, Y - MIN.y, STEPS_TIP - STEPS_FROM, 'stone', sx * 3.6, MIN.y, (STEPS_FROM + STEPS_TIP) / 2);
    box(c, H, 0.2, Y + 0.2 - MIN.y, STEPS_TIP - STEPS_FROM + 0.6, 'stone', sx * 3.3, MIN.y, (STEPS_FROM - 0.6 + STEPS_TIP) / 2);
  }

  // The tower.
  c.stage = S.tower;
  box(c, H, TW, TH - Y, TW, 'tower', TX, Y, TZ, { shell: 0.5 });
  box(c, H, TW + 0.5, 0.7, TW + 0.5, 'stone', TX, Y, TZ, { shell: 0.5 });
  for (const yy of [12.4, 18.2]) box(c, H, TW + 0.3, 0.3, TW + 0.3, 'stone', TX, yy, TZ, { shell: 0.4 });
  {
    const f = child(H, TX, 0, TZ + TW / 2);
    win(c, f, -1, 13.6, 0.75, 2.6, { round: true, fm: 'stone', mull: false });
    win(c, f, 1.1, 14.2, 0.75, 2.1, { round: true, fm: 'stone', mull: false });
    win(c, f, 0.2, 19.2, 0.9, 2.3, { round: true, fm: 'stone' });
    const s = child(H, TX - TW / 2, 0, TZ, -Math.PI / 2);
    win(c, s, 0, 19.2, 0.8, 2.1, { round: true, fm: 'stone', mull: false });
    win(c, s, 0.6, 13.6, 0.7, 2, { round: true, fm: 'stone', mull: false });
    const r = child(H, TX + TW / 2, 0, TZ, Math.PI / 2);
    win(c, r, 0, 19.2, 0.8, 2.1, { round: true, fm: 'stone', mull: false });
  }
  // The overhanging timber gallery.
  const GW = TOWER.gallery;
  const GY = TH;
  box(c, H, GW, 2.3, GW, 'wood', TX, GY, TZ);
  box(c, H, GW + 0.3, 0.28, GW + 0.3, 'dark', TX, GY, TZ);
  box(c, H, GW + 0.5, 0.3, GW + 0.5, 'dark', TX, GY + 2.3, TZ);
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    const f = child(H, TX + (Math.sin(a) * GW) / 2, 0, TZ + (Math.cos(a) * GW) / 2, a);
    timber(c, f, GW, GY + 0.2, GY + 2.2, 1.3);
    for (const wx of [-2, 0, 2]) win(c, f, wx, GY + 0.65, 0.55, 1, { mull: false, fm: 'dark' });
    for (let i = 0; i < 6; i++) box(c, f, 0.32, 0.8, (GW - TW) / 2 + 0.1, 'dark', -2.6 + i * 1.04, GY - 0.8, -(GW - TW) / 4, { rx: 0.25 });
  }

  // The left wing: stone below, a jettied timber storey above, under a steep mossy gable.
  const LX = -7.6;
  const LW = 10.2;
  const LD = 8.4;
  const LZ = -0.2;
  c.stage = S.walls;
  box(c, H, LW, 4.7, LD, 'stone', LX, Y, LZ, { shell: 0.5 });
  c.stage = S.timber;
  box(c, H, LW + 0.7, 0.4, LD + 0.7, 'dark', LX, Y + 4.7, LZ);
  box(c, H, LW + 0.6, 3.1, LD + 0.6, 'wood', LX, Y + 5.1, LZ, { shell: 0.5 });
  {
    const f = child(H, LX, 0, LZ + LD / 2);
    win(c, f, -3.2, 2.1, 1, 1.8, { round: true });
    win(c, f, -0.6, 2.1, 1, 1.8, { round: true });
    win(c, f, 2.6, 2.4, 0.9, 1.5, { round: true });
    for (let i = 0; i < 9; i++) box(c, f, 0.3, 0.5, 0.7, 'dark', -4.8 + i * 1.2, Y + 4.2, 0.1);
    const u = child(f, 0, 0, 0.3);
    timber(c, u, LW + 0.6, Y + 5.1, Y + 8.2, 1.7);
    for (const wx of [-2.6, 0, 2.6]) win(c, u, wx, Y + 5.7, 1.1, 1.8, { fm: 'dark' });
    const s = child(H, LX - LW / 2, 0, LZ, -Math.PI / 2);
    win(c, s, -1.5, 2.1, 1, 1.8, { round: true });
    win(c, s, 1.5, 2.1, 1, 1.8, { round: true });
    const su = child(s, 0, 0, 0.3);
    timber(c, su, LD + 0.6, Y + 5.1, Y + 8.2, 1.7);
    win(c, su, 0, Y + 5.7, 1.1, 1.8, { fm: 'dark' });
  }
  c.stage = S.roofs;
  const lg = gable(c, H, { x: LX, y: Y + 8.2, z: LZ, w: LW + 1, h: 9.6, d: LD + 0.6, oh: 0.9, roof: 'moss', face: 'dark' });
  {
    const f = child(lg.frame, 0, 0, (LD + 0.6) / 2);
    beam(c, f, -4.6, 0.2, 4.6, 0.2);
    beam(c, f, -3.4, 0.2, 0, 6.8);
    beam(c, f, 3.4, 0.2, 0, 6.8);
    beam(c, f, 0, 0.2, 0, 9);
    beam(c, f, -2.3, 2.6, 2.3, 2.6);
    beam(c, f, -4, 0.4, -1.2, 3.6, 0.1);
    beam(c, f, 4, 0.4, 1.2, 3.6, 0.1);
    win(c, f, -1, 3.3, 0.65, 2.6, { round: true, mull: false });
    win(c, f, 1, 3.3, 0.65, 2.6, { round: true, mull: false });
    win(c, f, 0, 6.2, 0.55, 1.4, { round: true, mull: false });
    // The weather vane goes up last.
    c.stage = S.finish;
    const v = child(lg.frame, 0, 9.9, (LD + 0.6) / 2 + 0.4);
    cylinder(c, v, 0.04, 0.06, 2.4, 'iron', 0, 0, 0);
    cbox(c, v, 1.2, 0.08, 0.08, 'iron', 0.4, 2.2, 0, { rz: 0.3 });
    ball(c, v, 0.2, 'iron', -0.1, 2.5, 0);
    c.stage = S.roofs;
  }
  // A dormer on the left roof's inner slope, facing the tower.
  {
    const d = child(H, -4.6, Y + 11.2, 1.2, Math.PI / 2);
    box(c, d, 2, 2.1, 2.6, 'wood', 0, 0, -0.4);
    win(c, d, 0, 0.35, 0.8, 1.3, { z: 0.9, fm: 'dark', mull: false });
    gable(c, d, { x: 0, y: 2.1, z: -0.3, w: 2.5, h: 1.7, d: 2.9, oh: 0.3, finial: false });
  }
  // The lean-to between the left wing and the porch.
  cbox(c, H, 2, 0.22, 3.2, 'slate', -2.4, Y + 5.6, 4.6, { rx: 0.5 });

  // The entrance porch: an arched doorway with lamps either side, under its own gable.
  const PX = -0.4;
  const PW = 4.8;
  const PD = 4.6;
  const PZ = 4.3;
  c.stage = S.walls;
  box(c, H, PW, 4.4, PD, 'stone', PX, Y, PZ, { shell: 0.5 });
  // The door light hangs a tile out from the porch: any closer and it washes the stone out.
  const lights: SpireLights = { lamps: [], door: [PX, Y + 4.4, PZ + PD / 2 + 4] };
  {
    const f = child(H, PX, Y, PZ + PD / 2);
    archSlab(c, f, arch(2.5, 3.7, true, -0.05), arch(1.6, 3.1, true), -0.1, 0.3, 'tower', 2);
    c.stage = S.windows;
    archSlab(c, f, arch(1.6, 3.1, true), null, -0.3, -0.02, 'wood', 2);
    beam(c, f, -0.8, 1.2, 0.8, 1.2, 0.02, 0.1, 'iron');
    beam(c, f, -0.8, 2.2, 0.8, 2.2, 0.02, 0.1, 'iron');
    ball(c, f, 0.14, 'iron', 0.45, 1.6, 0.06);
    for (const sx of [-1, 1]) {
      box(c, f, 0.32, 0.45, 0.32, 'lamp', sx * 1.55, 3.2, 0.4);
      box(c, f, 0.44, 0.1, 0.44, 'iron', sx * 1.55, 3.65, 0.4);
      lights.lamps.push([PX + sx * 1.55, Y + 3.4, PZ + PD / 2 + 1.4]);
      c.stage = S.walls;
      box(c, f, 0.5, 0.5, 0.5, 'dark', sx * 1.9, 4.1, 0.1);
      win(c, f, sx * 1.75, 1.6, 0.38, 1.1, { round: true, fm: 'tower', mull: false });
      c.stage = S.windows;
    }
  }
  c.stage = S.roofs;
  const pg = gable(c, H, { x: PX, y: Y + 4.4, z: PZ, w: PW + 0.4, h: 3.8, d: PD + 0.3, oh: 0.55, face: 'wood' });
  {
    const f = child(pg.frame, 0, 0, (PD + 0.3) / 2);
    beam(c, f, -2.3, 0.15, 2.3, 0.15);
    beam(c, f, 0, 0.15, 0, 3.4);
    beam(c, f, -1.6, 0.15, 0, 2.4, 0.1);
    beam(c, f, 1.6, 0.15, 0, 2.4, 0.1);
    win(c, f, -0.9, 0.45, 0.45, 0.9, { mull: false, fm: 'dark' });
    win(c, f, 0.9, 0.45, 0.45, 0.9, { mull: false, fm: 'dark' });
  }

  // The right wing: a tall stone storey, a jettied timber storey with a balcony, and a big front gable.
  const RX = 6.8;
  const RW = 9.4;
  const RD = 9;
  const RZ = 0;
  c.stage = S.walls;
  box(c, H, RW, 6.4, RD, 'stone', RX, Y, RZ, { shell: 0.5 });
  box(c, H, RW + 0.5, 0.5, RD + 0.5, 'stone', RX, Y, RZ, { shell: 0.5 });
  {
    const f = child(H, RX, 0, RZ + RD / 2);
    win(c, f, -3, 2.3, 1, 2, { round: true });
    win(c, f, -0.6, 2.3, 1, 2, { round: true });
    win(c, f, 2.6, 2.6, 0.8, 1.7, { round: true });
    const s = child(H, RX + RW / 2, 0, RZ, Math.PI / 2);
    win(c, s, -2, 2.3, 1, 2, { round: true });
    win(c, s, 1.6, 2.3, 1, 2, { round: true });
  }
  c.stage = S.timber;
  box(c, H, RW + 0.8, 0.4, RD + 0.8, 'dark', RX, Y + 6.4, RZ);
  box(c, H, RW + 0.6, 4.2, RD + 0.6, 'wood', RX, Y + 6.8, RZ, { shell: 0.5 });
  {
    const f = child(H, RX, 0, RZ + RD / 2 + 0.3);
    timber(c, f, RW + 0.6, Y + 6.8, Y + 11, 1.6);
    win(c, f, -3.4, Y + 7.6, 1, 2.2, { fm: 'dark' });
    win(c, f, -1.2, Y + 7.6, 1, 2.2, { fm: 'dark' });
    win(c, f, 2.4, Y + 7.6, 1.5, 2.4, { fm: 'dark', round: true });
    const s = child(H, RX + RW / 2 + 0.3, 0, RZ, Math.PI / 2);
    timber(c, s, RD + 0.6, Y + 6.8, Y + 11, 1.6);
    win(c, s, -2, Y + 7.6, 1.1, 2.2, { fm: 'dark' });
    win(c, s, 1.6, Y + 7.6, 1.1, 2.2, { fm: 'dark' });
    // Corbels under the jetty.
    for (let i = 0; i < 8; i++) box(c, H, 0.3, 0.7, 0.8, 'dark', RX - RW / 2 + 0.6 + i * 1.18, Y + 5.8, RZ + RD / 2 + 0.2);
  }
  // The balcony on the front-right corner (balusters spaced to read as voxels).
  c.stage = S.windows;
  {
    const b = child(H, RX + 2.3, Y + 6.8, RZ + RD / 2 + 0.3);
    box(c, b, 5.6, 0.3, 2.1, 'dark', 0, -0.3, 1);
    for (let i = 0; i < 5; i++) box(c, b, 0.3, 1.3, 1.6, 'wood', -2.4 + i * 1.2, -1.5, 0.9, { rx: -0.35 });
    box(c, b, 5.6, 0.16, 0.22, 'wood', 0, 1.05, 2);
    box(c, b, 0.22, 0.16, 2.1, 'wood', 2.7, 1.05, 1);
    for (let i = 0; i <= 11; i++) box(c, b, 0.12, 1.05, 0.12, 'wood', -2.75 + i * 0.5, 0, 2);
    for (let i = 0; i <= 4; i++) box(c, b, 0.12, 1.05, 0.12, 'wood', 2.7, 0, 0.1 + i * 0.47);
    for (const px of [-2.75, 0, 2.75]) box(c, b, 0.26, 4.2, 0.26, 'dark', px, 0, 2);
    box(c, b, 5.9, 0.32, 2.4, 'dark', 0, 4.2, 1);
    const front = child(b, 0, 0, 2.05);
    for (const px of [-2.75, 0, 2.75]) beam(c, front, px, 3.2, px + (px > 0 ? -0.8 : 0.8), 4.2, 0, 0.14, 'wood');
  }
  // The big front gable of the right wing, with its two arched frames.
  c.stage = S.roofs;
  const rg = gable(c, H, { x: RX + 0.8, y: Y + 11, z: RZ, w: RW + 0.2, h: 11.6, d: RD + 0.6, oh: 0.9, face: 'dark' });
  {
    const f = child(rg.frame, 0, 0, (RD + 0.6) / 2);
    archSlab(c, f, arch(6.6, 8.4, true, 0.2), arch(5.9, 7.8, true, 0.3), 0, 0.25, 'wood', 3);
    archSlab(c, f, arch(3.8, 6.4, true, 0.3), arch(3.3, 5.9, true, 0.4), 0, 0.25, 'wood', 3);
    beam(c, f, -4.4, 0.2, 4.4, 0.2, 0.14, 0.3, 'wood');
    beam(c, f, 0, 6.7, 0, 10.4, 0.14, 0.22, 'wood');
    beam(c, f, -2.9, 0.3, -1.9, 4.8, 0.14, 0.2, 'wood');
    beam(c, f, 2.9, 0.3, 1.9, 4.8, 0.14, 0.2, 'wood');
    win(c, f, 0, 1.2, 1.3, 4, { round: true });
    win(c, f, 0, 7.6, 0.5, 1.3, { round: true, mull: false });
  }
  // The side roof joining the right gable to the tower, with a dormer.
  gable(c, H, { x: 3.9, y: Y + 11, z: RZ, w: RD + 0.4, h: 8.2, d: 5.8, oh: 0.7, ry: Math.PI / 2, barge: false, finial: false });
  {
    const d = child(H, 3.3, Y + 11.8, 3.2);
    box(c, d, 2.3, 2.6, 2.6, 'wood', 0, 0, -0.4);
    const f = child(d, 0, 0, 0.9);
    timber(c, f, 2.3, 0.1, 2.5, 1.2);
    win(c, f, 0, 0.5, 0.9, 1.5, { fm: 'dark', z: 0.1 });
    gable(c, d, { x: 0, y: 2.6, z: -0.3, w: 2.9, h: 2, d: 3, oh: 0.35 });
  }
  // The flared spire over the gallery, with a dormer on its front face, and the four corner turrets.
  pyramid(c, H, TX, GY + 3.4, TZ, 6.6, 11.6, 'slate', 0.75);
  {
    const d = child(H, TX, GY + 3.2, TZ + 2.1);
    box(c, d, 1.7, 1.9, 2.6, 'wood', 0, 0, 0);
    win(c, d, 0, 0.35, 0.7, 1.2, { z: 1.3, fm: 'dark', mull: false });
    gable(c, d, { x: 0, y: 1.9, z: 0.1, w: 2.1, h: 1.5, d: 2.8, oh: 0.3 });
  }
  turret(c, H, TX - GW / 2, GY - 0.6, TZ + GW / 2, 0.75, 3.2, 5.2);
  turret(c, H, TX + GW / 2, GY + 0.2, TZ + GW / 2, 0.5, 2.3, 3.2);
  turret(c, H, TX - GW / 2, GY + 0.2, TZ - GW / 2, 0.5, 2.3, 3.2);
  turret(c, H, TX + GW / 2, GY + 0.2, TZ - GW / 2, 0.5, 2.3, 3.2);
  // A slender turret between the tower and the right roof.
  turret(c, H, 3.4, Y + 17.4, -1.2, 0.7, 4.4, 6.4);

  // Last of all: the chimneys, the spire's tip and the shrubs.
  c.stage = S.finish;
  spike(c, H, TX, GY + 14.9, TZ, 3);
  box(c, H, 1, 4.2, 1, 'brick', -6.2, Y + 14, -2.4);
  box(c, H, 1.3, 0.3, 1.3, 'dark', -6.2, Y + 18.2, -2.4);
  box(c, H, 1.5, 11.5, 1.5, 'stone', 7.4, Y + 14.5, -1.6);
  box(c, H, 1.9, 0.35, 1.9, 'dark', 7.4, Y + 26, -1.6);
  box(c, H, 1.4, 0.9, 1.4, 'stone', 7.4, Y + 26.35, -1.6);
  pyramid(c, H, 7.4, Y + 27.25, -1.6, 2.1, 2.6);
  spike(c, H, 7.4, Y + 29.7, -1.6, 1.6);
  const rng = makeRng(7);
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) ball(c, H, 0.45 + rng() * 0.25, 'green', sx * 3.6 + (rng() - 0.5) * 0.8, Y + 0.3 + rng() * 0.3, (STEPS_FROM + STEPS_TIP) / 2 + (rng() - 0.5) * 0.6, 0.8);
  for (let i = 0; i < 26; i++) {
    const x = -14 + rng() * 27;
    const z = 5.2 + rng() * 2.4;
    const r = 0.3 + rng() * 0.3;
    if (Math.abs(x) < 3.4) continue;
    ball(c, H, r, 'green', x, Y + 0.15 + r * 0.5, z, 0.7);
  }
  return lights;
}

// ---- The ruins -----------------------------------------------------------------------------------

/** Ground and terrace top, in voxels above the bottom of the grid. */
const GROUND_V = -MIN.y * VPU;
const TERRACE_V = Math.round((Y - MIN.y) * VPU);

/** How high the old stone still stands over a column, in voxels (by build stage). */
function ruinTop(stage: number, i: number, k: number) {
  // Noise in model units, so the breaks keep their proportions whatever the voxel size.
  const n = valueNoise2((i * 0.36) / VPU, (k * 0.36) / VPU, 11);
  const jag = Math.floor(hash3(i >> 1, 3, k >> 1) * (VPU * 0.75));
  if (stage === S.terrace) {
    // Whole, but for a few chunks broken out of the edges and the steps.
    return valueNoise2((i * 0.52) / VPU, (k * 0.52) / VPU, 5) < 0.24 ? GROUND_V + jag : Infinity;
  }
  if (stage === S.walls) return TERRACE_V + Math.round((0.22 + 0.55 * n) * 6 * VPU) + jag;
  if (stage === S.tower) return TERRACE_V + Math.round((2 + 4.5 * n) * VPU) + jag;
  return -1;
}

/** Old stone: darker and weathered, with moss and lichen. */
function weather(color: number, i: number, j: number, k: number) {
  const h = speck(i, j, k, 1);
  if (h < 0.16 || (valueNoise2((i + k) * 0.2, j * 0.2, 31) > 0.7 && h < 0.6)) return h < 0.07 ? P.mossDark : P.moss;
  if (color === P.stonePale || color === P.stoneLight) return P.stone;
  if (color === P.stone) return h < 0.6 ? P.stoneDark : P.stone;
  if (color === STAIN) return P.stoneDark;
  return color;
}

/** Rubble, fallen beams and slates, the spire's broken tip and weeds, lying in and around the ruins. */
function debris(c: Canvas) {
  const H = ROOT;
  const rng = makeRng(31);
  const rubble = (x: number, z: number, r: number, h: number) => {
    ball(c, H, r, 'stone', x, Y, z, h / r);
    for (let i = 0; i < 6; i++) box(c, H, 0.5 + rng() * 0.6, 0.4 + rng() * 0.4, 0.5 + rng() * 0.6, rng() < 0.5 ? 'plinth' : 'tower', x + (rng() - 0.5) * r * 2.4, Y, z + (rng() - 0.5) * r * 2.4, { ry: rng() * 3 });
  };
  // Heaps of fallen stone in the wings, by the tower and on the terrace.
  rubble(-8.6, -1.2, 2.2, 1.3);
  rubble(-5.4, 1.8, 1.4, 0.9);
  rubble(6.2, 0.8, 2.4, 1.5);
  rubble(9.4, -2.6, 1.4, 0.8);
  rubble(-0.6, -1.5, 1.8, 1.4);
  rubble(-11.2, 6.2, 1.1, 0.6);
  rubble(10.4, 6.6, 1.3, 0.7);
  rubble(2.4, 7.4, 0.8, 0.5);
  // Fallen, blackened beams.
  const beams: [number, number, number, number, number][] = [
    [-7.6, -0.4, 7.5, 0.5, 0.2],
    [-6.2, 2.4, 5.2, -0.3, -0.15],
    [6.4, -1.6, 8.2, 0.9, 0.25],
    [7.4, 2.2, 6, -0.6, 0.1],
    [-1.6, 3.6, 4.6, 1.3, -0.3],
    [4.8, 6.4, 3.4, 0.2, 0.1],
  ];
  for (const [x, z, len, ry, rz] of beams) cbox(c, H, len, 0.34, 0.34, 'dark', x, Y + 0.5, z, { ry, rz });
  // Slates slid off the old roofs.
  for (let i = 0; i < 40; i++) {
    const x = -13 + rng() * 26;
    const z = -4 + rng() * 11.5;
    cbox(c, H, 0.6 + rng() * 0.5, 0.12, 0.4 + rng() * 0.4, 'slate', x, Y + 0.2 + rng() * 0.5, z, { ry: rng() * 3, rx: (rng() - 0.5) * 0.6 });
  }
  // The spire's broken tip, lying across the terrace by the porch.
  {
    const f = child(H, -10.6, Y + 1.2, 6.6, 0.4, 0, Math.PI / 2 - 0.12);
    pyramid(c, f, 0, 0, 0, 2.4, 5, 'slate');
  }
  // Weeds and a sapling growing up through the floors.
  const weeds: [number, number, number][] = [
    [-9.8, 2.4, 0.9],
    [-4.2, -3.2, 0.7],
    [4.0, 3.0, 0.8],
    [10.8, 1.4, 1],
    [1.2, -3.4, 0.6],
    [-13.4, 2.2, 0.7],
    [13.6, 3.6, 0.8],
  ];
  for (const [x, z, r] of weeds) ball(c, H, r, 'green', x, Y + r * 0.4, z, 0.75);
  cylinder(c, H, 0.14, 0.22, 3.4, 'dark', 8.6, Y, 2.6);
  ball(c, H, 1.3, 'green', 8.6, Y + 3.8, 2.6, 0.8);
  ball(c, H, 0.9, 'green', 9.4, Y + 3.2, 2.0, 0.8);
}

// ---- Building it ---------------------------------------------------------------------------------

export interface SpireHouseModels {
  /** Every finished voxel, with its part (see `partTag`, `RUIN_TAG`) alongside. */
  grid: VoxelGrid;
  tags: Uint8Array;
  /** The rubble, beams and weeds cleared away by the first stage. */
  debris: VoxelModel;
  lights: SpireLights;
}

/** Builds the house, finds its ruins and lays out the debris. */
export function spireHouse(): SpireHouseModels {
  const c = new Canvas();
  const lights = house(c);
  // The ruins: what's left standing of the stone stages, weathered.
  const g = c.grid;
  for (let j = 0; j < SY; j++)
    for (let k = 0; k < SZ; k++)
      for (let i = 0; i < SX; i++) {
        const idx = g.index(i, j, k);
        if (!g.data[idx] || !(c.prio[idx] & STONY_BIT)) continue;
        const stage = c.tag[idx] >> 1;
        if (j >= ruinTop(stage, i, k)) continue;
        c.tag[idx] = RUIN_TAG;
        g.set(i, j, k, weather(g.data[idx] & 0xffffff, i, j, k));
      }
  // The rubble lies low: its grid is only as high as the sapling growing through it. Indices match
  // the full grid's below that height (same width and depth, rows stacked from the bottom).
  const d = new Canvas(Math.ceil((Y + 6 - MIN.y) * VPU));
  debris(d);
  const deb = new VoxelModel(SX, d.sy, SZ, SPIRE_PIVOT);
  // Debris only where nothing of the ruins stands.
  for (let idx = 0; idx < d.grid.data.length; idx++) if (d.grid.data[idx] && !(c.tag[idx] === RUIN_TAG && g.data[idx])) deb.grid.data[idx] = d.grid.data[idx];
  return { grid: g, tags: c.tag, debris: deb, lights };
}

/** Turns a point in model units into voxels from the pivot (as meshes are placed). */
export const modelToVoxel = (x: number, y: number, z: number): [number, number, number] => [x * VPU, y * VPU, z * VPU];
