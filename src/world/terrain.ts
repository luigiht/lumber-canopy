import * as THREE from 'three';
import { WORLD, pathDist, polylineDist, roadOffset, type WorldConfig } from '@/config/world';
import { FIELD } from '@/config/field';
import { GREENHOUSE } from '@/config/greenhouse';
import { PALETTE as P } from '@/voxel/palette';
import { VoxelGrid } from '@/voxel/VoxelModel';
import { greedyMesh } from '@/voxel/greedyMesh';
import { surfaceClass } from '@/voxel/surfaces';
import { hash3, valueNoise2 } from '@/voxel/rng';

export const enum Mat {
  Grass = 0,
  Dirt = 1,
  Bed = 2,
  Rock = 3,
  Bank = 4,
  Road = 5,
}

const ROCK_BLOCK = 4; // rock cubes are 4 terrain voxels (half a tile) on a side
/** Stone from shadow to highlight, for bevelled, speckled rock blocks. */
const ROCK_TONES = [P.stoneDeep, P.stoneDark, P.stone, P.stoneLight, P.stonePale];
const CHUNK = 64; // terrain columns per mesh chunk

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Catmull-Rom smoothing of the stream's control points so bends read as curves, not kinks.
 * Points must increase in z; the smoothed path keeps that order.
 */
function smoothPath(points: [number, number][], steps = 4): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const pt: [number, number] = [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
      if (!out.length || pt[1] > out[out.length - 1][1]) out.push(pt);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Natural ground height (tiles) outside the stream and rock ledge, shared by the detailed and far
 * terrain so they meet without a seam. Flat inside the play area; beyond it the land swells into
 * forested hills that rise behind the clearing, with a flat valley kept along the stream.
 */
/** Distance from (x,z) to the edge of the road or the bridge path (negative inside). */
export function roadDist(cfg: WorldConfig, x: number, z: number) {
  const { road } = cfg;
  return Math.min(roadOffset(x, z, road) - road.halfWidth, pathDist(x, z, road) - road.pathHalfWidth);
}

/**
 * How far (x,z) is from open lake water, measured like the stream distance: under the stream's half
 * width means water. Islands are land. Infinity when the layout has no lake.
 */
export function lakeDist(cfg: WorldConfig, x: number, z: number) {
  const lake = cfg.lake;
  if (!lake) return Infinity;
  const ragged = (valueNoise2(x * 0.35, z * 0.35, cfg.seed + 31) - 0.5) * lake.noise;
  const e = Math.hypot((x - lake.x) / lake.rx, (z - lake.z) / lake.rz);
  let d = (e - 1) * Math.min(lake.rx, lake.rz) + ragged;
  for (const isl of lake.islands) d = Math.max(d, isl.r - Math.hypot(x - isl.x, z - isl.z) + ragged * 0.5);
  return d + cfg.stream.halfWidth;
}

export function landHeight(cfg: WorldConfig, x: number, z: number, streamDist: number) {
  const { hills, playSize, stream } = cfg;
  const edge = Math.max(Math.abs(x), Math.abs(z)) - playSize / 2;
  if (edge <= 0.5) return 0;
  const back = -(x + z) / Math.SQRT2;
  const r = Math.hypot(x, z);
  let h = Math.max(0, back - hills.start) * hills.slope + Math.max(0, r - 28) * 0.12;
  h += (valueNoise2(x * 0.18, z * 0.18, cfg.seed + 21) - 0.3) * hills.noise * clamp01((edge - 0.5) / 6);
  h *= clamp01((streamDist - stream.halfWidth - 1) / hills.valley);
  // The road and its path stay flat, easing back into the land over a couple of tiles.
  h *= clamp01((roadDist(cfg, x, z) - 0.4) / 2.5);
  // Building plots are levelled.
  for (const r of cfg.flat ?? []) h *= clamp01(Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ)) / r.ease);
  return Math.max(0, h);
}

/**
 * Column-based terrain slab. Terrain voxels are 1/res tiles. Column (i,k) covers
 * world x ∈ [-size/2 + i/res, ...). Ground level (world y = 0) is `ground` voxels above the slab bottom.
 */
export class Terrain {
  readonly cfg: WorldConfig;
  readonly res: number;
  readonly cols: number;
  readonly ground: number;
  readonly voxel: number;
  readonly height: Int16Array; // filled voxel count per column (top, exclusive)
  readonly mat: Uint8Array;
  readonly waterTop: Int16Array; // 0 = no water
  readonly streamDist: Float32Array; // distance to stream centreline in tiles
  readonly clearingE: Float32Array; // <1 inside the clearing
  readonly grid: VoxelGrid;
  readonly water: VoxelGrid;
  /** Smoothed stream centreline. */
  readonly path: [number, number][];
  /** Grass columns that turn to dirt when the greenhouse path appears (see setGreenhousePath). */
  private readonly ghPathCols: number[] = [];
  private ghPathOn = false;
  /** Terrain meshes by chunk, so a few can be rebuilt when the ground changes. */
  private readonly chunks = new Map<string, THREE.Mesh>();

  constructor(cfg: WorldConfig = WORLD) {
    this.cfg = cfg;
    this.path = smoothPath(cfg.stream.points);
    this.res = cfg.terrainRes;
    this.cols = cfg.size * this.res;
    this.voxel = 1 / this.res;
    this.ground = Math.round(cfg.slabDepth * this.res);
    const n = this.cols * this.cols;
    this.height = new Int16Array(n);
    this.mat = new Uint8Array(n);
    this.waterTop = new Int16Array(n);
    this.streamDist = new Float32Array(n);
    this.clearingE = new Float32Array(n);

    this.layout();
    let maxH = 0;
    for (let c = 0; c < n; c++) maxH = Math.max(maxH, this.height[c], this.waterTop[c]);
    maxH += 1;
    this.grid = new VoxelGrid(this.cols, maxH, this.cols);
    this.water = new VoxelGrid(this.cols, maxH, this.cols);
    this.fill();
  }

  // ---- coordinate helpers -------------------------------------------------

  colToWorld(i: number) {
    return -this.cfg.size / 2 + (i + 0.5) / this.res;
  }
  worldToCol(x: number) {
    return Math.floor((x + this.cfg.size / 2) * this.res);
  }
  idx(i: number, k: number) {
    return i + k * this.cols;
  }
  /** Column at world (x,z) or -1 if off the map. */
  colAt(x: number, z: number) {
    const i = this.worldToCol(x);
    const k = this.worldToCol(z);
    if (i < 0 || k < 0 || i >= this.cols || k >= this.cols) return -1;
    return this.idx(i, k);
  }
  /** World y of the solid top surface at (x,z). */
  heightAt(x: number, z: number) {
    const c = this.colAt(x, z);
    return c < 0 ? 0 : (this.height[c] - this.ground) * this.voxel;
  }
  /** World y of the water surface at (x,z), or the ground if there's no water there. */
  waterHeightAt(x: number, z: number) {
    const c = this.colAt(x, z);
    if (c < 0 || !this.waterTop[c]) return this.heightAt(x, z);
    return (this.waterTop[c] - this.ground) * this.voxel;
  }
  matAt(x: number, z: number): Mat {
    const c = this.colAt(x, z);
    return c < 0 ? Mat.Grass : (this.mat[c] as Mat);
  }
  streamDistAt(x: number, z: number) {
    const c = this.colAt(x, z);
    return c < 0 ? Infinity : this.streamDist[c];
  }
  clearingAt(x: number, z: number) {
    const c = this.colAt(x, z);
    return c < 0 ? Infinity : this.clearingE[c];
  }

  waterLevelAt(z: number) {
    for (const s of this.cfg.stream.steps) if (z < s.zBelow) return s.level;
    return this.cfg.stream.steps[this.cfg.stream.steps.length - 1].level;
  }

  /** Stream centreline x at a given z (stream is monotonic in z). */
  streamXAt(z: number) {
    const pts = this.path;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[i + 1];
      if (z >= z0 && z <= z1) return x0 + ((z - z0) / (z1 - z0)) * (x1 - x0);
    }
    return pts[pts.length - 1][0];
  }

  // ---- generation ---------------------------------------------------------

  distToStream(x: number, z: number) {
    const pts = this.path;
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      // The path runs monotonically in z, so segments far away in z can be skipped cheaply.
      if (z < az - best || z > bz + best) continue;
      const vx = bx - ax;
      const vz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
      const dx = x - (ax + vx * t);
      const dz = z - (az + vz * t);
      best = Math.min(best, Math.hypot(dx, dz));
    }
    return this.cfg.lake ? Math.min(best, lakeDist(this.cfg, x, z)) : best;
  }

  private layout() {
    const { cfg, res, ground } = this;
    const { stream, clearing, ledge, seed } = cfg;
    const toVox = (tiles: number) => Math.round(tiles * res);
    // The garden field and the greenhouse path are the valley's alone.
    const valley = cfg.valley !== false;

    for (let k = 0; k < this.cols; k++) {
      for (let i = 0; i < this.cols; i++) {
        const c = this.idx(i, k);
        const x = this.colToWorld(i);
        const z = this.colToWorld(k);

        // Stream wobble keeps banks from looking ruled.
        const wob = (valueNoise2(x * 1.3, z * 1.3, seed) - 0.5) * 0.35;
        const sd = this.distToStream(x, z) + wob;
        this.streamDist[c] = sd;

        const cn = (valueNoise2(x * 0.45, z * 0.45, seed + 1) - 0.5) * clearing.noise;
        const e = ((x - clearing.x) / clearing.rx) ** 2 + ((z - clearing.z) / clearing.rz) ** 2 + cn;
        this.clearingE[c] = e;

        const level = this.waterLevelAt(z);
        const inStream = sd < stream.halfWidth;

        // Rock ledge around the upper stream.
        const ledgeNoise = (valueNoise2(x * 0.7, z * 0.7, seed + 2) - 0.5) * ledge.noise;
        const inLedge = z < ledge.zBelow && sd < stream.halfWidth + ledge.reach + ledgeNoise;

        if (inStream) {
          this.mat[c] = Mat.Bed;
          // Water surface at this step's level; bed a couple of voxels below.
          const wt = ground + toVox(level);
          this.waterTop[c] = wt;
          this.height[c] = wt - toVox(stream.bedDepth - stream.surfaceDrop);
          // Waterfall sheet: the first few columns below a step carry the upper level down.
          for (let s = 0; s < stream.steps.length - 1; s++) {
            const step = stream.steps[s];
            if (z >= step.zBelow && z < step.zBelow + 0.25) this.waterTop[c] = ground + toVox(step.level);
          }
        } else if (inLedge) {
          this.mat[c] = Mat.Rock;
          const bi = Math.floor(i / ROCK_BLOCK);
          const bk = Math.floor(k / ROCK_BLOCK);
          const stepTop = ground + toVox(level);
          const base = ground + ROCK_BLOCK * Math.ceil((stepTop - ground + 1) / ROCK_BLOCK);
          const extra = ROCK_BLOCK * Math.floor(hash3(bi, seed, bk) * 2.2);
          // Lower toward the outside of the ledge so it reads as a slope of stacked blocks.
          const outer = sd > stream.halfWidth + ledge.reach * 0.75 ? -ROCK_BLOCK : 0;
          const land = ground + toVox(landHeight(cfg, x, z, sd));
          let h = Math.max(land, base + extra + outer);
          // Rounded blocks, like the forest boulders: most top corners are chipped off a voxel.
          const lx = i % ROCK_BLOCK;
          const lz = k % ROCK_BLOCK;
          const corner = (lx === 0 || lx === ROCK_BLOCK - 1) && (lz === 0 || lz === ROCK_BLOCK - 1);
          if (corner && h > land && hash3(i, 61, k) < 0.7) h--;
          this.height[c] = h;
        } else {
          this.height[c] = ground + toVox(landHeight(cfg, x, z, sd));
          const bankW = 0.28 + hash3(i, 3, k) * 0.12;
          const onRoad = roadOffset(x, z, cfg.road) < cfg.road.halfWidth;
          // Footpaths are the same brown dirt as the cabin clearing, with a slightly ragged edge.
          const pd = pathDist(x, z, cfg.road) - cfg.road.pathHalfWidth;
          const onPath = pd + (valueNoise2(x * 2.1, z * 2.1, seed + 9) - 0.5) * 0.3 < 0;
          // Paths run right over the bank to the bridge abutments, so they meet the bridge.
          if (sd < stream.halfWidth + bankW && !(onPath && sd > stream.halfWidth + 0.06)) this.mat[c] = Mat.Bank;
          else if (onRoad) this.mat[c] = Mat.Road;
          else if (onPath) this.mat[c] = Mat.Dirt;
          // The garden field's patch is bare ground, like around the cabin.
          else if (valley && this.isFieldDirt(i, k)) this.mat[c] = Mat.Dirt;
          else if (this.isDirt(i, k, e)) this.mat[c] = Mat.Dirt;
          else {
            this.mat[c] = Mat.Grass;
            // Grass that the greenhouse path will cover once the greenhouse is finished.
            if (valley && this.isGreenhousePathDirt(i, k)) this.ghPathCols.push(c);
          }
        }
      }
    }
  }

  /**
   * Whether (x,z) is within `margin` of the footpath to the greenhouse door (built or not), for
   * keeping scattered plants off it.
   */
  onGreenhousePath(x: number, z: number, margin = 0) {
    if (this.cfg.valley === false) return false;
    return polylineDist(x, z, [GREENHOUSE.path]) - GREENHOUSE.pathHalfWidth < margin;
  }

  /**
   * The greenhouse path's bare ground, frayed like the garden field's: the path with a ragged edge,
   * then loose pixels of soil scattered past it that thin out over half a tile or so.
   */
  private isGreenhousePathDirt(i: number, k: number) {
    const x = this.colToWorld(i);
    const z = this.colToWorld(k);
    const out = polylineDist(x, z, [GREENHOUSE.path]) - GREENHOUSE.pathHalfWidth;
    const reach = 0.7;
    if (out > reach + 0.25) return false;
    // A wobbly band of bare ground first, then single pixels that get rarer with distance.
    const edge = out + (valueNoise2(x * 2.1, z * 2.1, this.cfg.seed + 9) - 0.5) * 0.3;
    if (edge < 0.08) return true;
    return edge < reach && hash3(i, 29, k) < 0.85 * (1 - edge / reach) ** 1.3;
  }

  /**
   * Shows or hides the dirt footpath from the clearing to the greenhouse door: recolours its columns
   * and rebuilds only the terrain chunks they're in.
   */
  setGreenhousePath(on: boolean) {
    if (on === this.ghPathOn) return;
    this.ghPathOn = on;
    const dirty = new Set<string>();
    for (const c of this.ghPathCols) {
      const i = c % this.cols;
      const k = (c - i) / this.cols;
      const mat = on ? Mat.Dirt : Mat.Grass;
      this.mat[c] = mat;
      const top = this.height[c];
      for (let y = Math.max(0, top - 2); y < top; y++) this.grid.set(i, y, k, this.columnColor(i, y, k, top, mat));
      dirty.add(`${i - (i % CHUNK)},${k - (k % CHUNK)}`);
    }
    for (const key of dirty) {
      const mesh = this.chunks.get(key);
      if (!mesh) continue;
      const [ci, ck] = key.split(',').map(Number);
      const old = mesh.geometry;
      mesh.geometry = this.chunkGeometry(ci, ck);
      old.dispose();
    }
  }

  /** How wet the ground is from a waterfall's spray: 1 right beside a fall, fading to 0 about a tile and a half away. */
  private nearFall(x: number, z: number, sd: number) {
    const { steps, halfWidth } = this.cfg.stream;
    let best = 0;
    for (const s of steps.slice(0, -1)) {
      const d = Math.hypot(Math.max(0, sd - halfWidth), z - (s.zBelow + 0.1));
      best = Math.max(best, 1 - d / 1.6);
    }
    return best;
  }

  /**
   * The garden field's bare patch: solid inside the fence, then loose pixels of soil scattered past
   * it that thin out over most of a tile, so its edge isn't a straight line.
   */
  private isFieldDirt(i: number, k: number) {
    const x = this.colToWorld(i);
    const z = this.colToWorld(k);
    const out = Math.max(Math.abs(x - FIELD.x) - FIELD.halfX, Math.abs(z - FIELD.z) - FIELD.halfZ);
    if (out < 0) return true;
    const reach = 0.85;
    // A wobbly band of bare ground first, then single pixels that get rarer with distance.
    const edge = out + (valueNoise2(x * 3.1, z * 3.1, this.cfg.seed + 17) - 0.5) * 0.45;
    if (edge < 0.18) return true;
    return edge < reach && hash3(i, 23, k) < 0.8 * (1 - edge / reach) ** 1.3;
  }

  private isDirt(i: number, k: number, e: number) {
    if (e > 1.08) return false;
    const x = this.colToWorld(i);
    const z = this.colToWorld(k);
    // Grass patches poking through the dirt, as in the reference.
    const patch = valueNoise2(x * 0.9, z * 0.9, this.cfg.seed + 5);
    if (patch > 0.86 - (1 - Math.min(1, e)) * 0.06) return false;
    if (e > 0.88) return hash3(i, 7, k) < (1.08 - e) / 0.2;
    return true;
  }

  /**
   * Painted-style ground colour: large, calm colour regions from low-frequency noise (like flat
   * illustration fills) instead of per-voxel speckle.
   */
  private columnColor(i: number, y: number, k: number, top: number, mat: Mat): number {
    const depth = top - 1 - y;
    const x = this.colToWorld(i);
    const z = this.colToWorld(k);
    // Very small jitter only softens the borders between regions.
    const j = (hash3(i, y, k) - 0.5) * 0.06;

    if (mat === Mat.Rock && y >= this.ground - 1) {
      // Half-tile weathered stone blocks, in the style of the forest boulders (stoneBlock in
      // voxel/models/ground.ts): each has its own tone, a lit top course and shaded underside, edges
      // that catch the light on the sunny side and darken into the joints on the other, a speckled
      // grain, a crack down some faces, and a moss cap that drips over the edges.
      const bi = Math.floor(i / ROCK_BLOCK);
      const ly = (((y - this.ground) % ROCK_BLOCK) + ROCK_BLOCK) % ROCK_BLOCK;
      const by = Math.floor((y - this.ground) / ROCK_BLOCK);
      const bk = Math.floor(k / ROCK_BLOCK);
      const lx = i % ROCK_BLOCK;
      const lz = k % ROCK_BLOCK;
      const last = ROCK_BLOCK - 1;
      const tone = hash3(bi, by, bk);
      const salt = Math.floor(hash3(bk, bi, by + 5) * 97);
      let level = tone < 0.3 ? 3 : tone < 0.75 ? 2 : 1; // index into ROCK_TONES
      if (ly === last) level++; // lit top course
      else if (ly === 0) level--; // shaded underside
      // Bevelled edges: the sunny (+x, +z) edges are lighter, the far ones sink into the joints.
      const litX = lx === last;
      const litZ = lz === last;
      if (litX && litZ) level += 2;
      else if (litX || litZ) level++;
      else if ((lx === 0 || lz === 0) && ly < last && hash3(i, by, k + 77) < 0.6) level--;
      // The top surface's rim is the palest stone.
      if (depth === 0 && (litX || litZ)) level++;
      const grain = hash3(i, y, k);
      if (grain < 0.1) level--;
      else if (grain > 0.92) level++;
      // Beside the falls the spray keeps the stone dark and wet, and moss hangs further down it.
      const wet = this.nearFall(x, z, this.streamDist[this.idx(i, k)]);
      if (wet > 0 && hash3(i, y, k + 3) < wet) level--;
      // A short crack down the face of about a third of the blocks.
      if (salt % 3 === 0 && depth > 0 && ly > 0 && ly < last && (salt & 1 ? lx : lz) === 1 + (salt % 2)) return P.stoneDeep;
      // Moss: most blocks wear a patchy cap (a few are bare), with drips down the edges.
      if (hash3(bi, by + 3, bk) > 0.2) {
        const moss = Math.sin(i * 0.9 + salt) + Math.cos(k * 0.8 + salt * 0.5) + j;
        const edge = lx === 0 || lz === 0 || litX || litZ;
        if (depth === 0 && moss > -0.5) return moss > 0.6 ? P.moss : P.mossDark;
        if (depth === 1 && moss > 0.5 && edge) return P.mossDark; // over the edge
        if (depth === 2 && moss > 1.1 && edge && hash3(i, y, k + 9) < 0.6) return P.moss; // a drip
        // Long, ragged curtains of moss down the wet faces by the falls.
        if (wet > 0 && depth >= 1 && depth <= 2 + Math.floor(wet * 5 * hash3(i, 19, k)) && moss > 0.2 - wet)
          return hash3(i, y, k + 21) < 0.35 ? P.moss : P.mossDark;
      }
      return ROCK_TONES[Math.max(0, Math.min(ROCK_TONES.length - 1, level))];
    }

    if (depth === 0) {
      switch (mat) {
        case Mat.Dirt: {
          const n = valueNoise2(x * 0.7, z * 0.7, 11) + j;
          return n < 0.3 ? P.dirtDark : n < 0.72 ? P.dirt : P.dirtLight;
        }
        case Mat.Road: {
          // Worn asphalt with gravel shoulders and a faded dashed centre line.
          const off = roadOffset(x, z, this.cfg.road);
          if (off > this.cfg.road.halfWidth - 0.14) return hash3(i, 5, k) < 0.5 ? P.gravel : P.stoneDark;
          if (off < 0.07 && ((z % 1.5) + 1.5) % 1.5 < 0.75) return P.roadLine;
          return valueNoise2(x * 1.1, z * 1.1, 19) + j < 0.45 ? P.asphaltDark : P.asphalt;
        }
        case Mat.Bed:
          return valueNoise2(x * 1.5, z * 1.5, 13) + j < 0.5 ? P.gravel : P.dirtDark;
        case Mat.Bank:
          return valueNoise2(x * 1.2, z * 1.2, 17) + j < 0.5 ? P.dirtDark : P.stone;
        default: {
          const n = valueNoise2(x * 0.45, z * 0.45, 9) + j;
          return n < 0.36 ? P.grassDark : n < 0.66 ? P.grass : P.grassLight;
        }
      }
    }
    if (depth === 1 && mat === Mat.Grass) return P.grassDark;
    // Earth in clean strata on exposed walls.
    if (y < 3) return P.earthDeep;
    if (y < 6) return P.soilDark;
    return P.soil;
  }

  private fill() {
    for (let k = 0; k < this.cols; k++)
      for (let i = 0; i < this.cols; i++) {
        const c = this.idx(i, k);
        const top = this.height[c];
        const mat = this.mat[c] as Mat;
        for (let y = 0; y < top; y++) this.grid.set(i, y, k, this.columnColor(i, y, k, top, mat));
        const wt = this.waterTop[c];
        for (let y = top; y < wt; y++) {
          const z = this.colToWorld(k);
          const col = this.fallColor(i, y, k, z, wt) ?? this.poolColor(i, y, k, c, z);
          this.water.set(i, y, k, col);
        }
      }
  }

  /**
   * A waterfall's sheet (the columns just below a step, carrying the upper level down): vertical
   * bands of foam, aqua, light and mid blue per column, a foamy lip along the crest, white churn at
   * the bottom and flecks of spray, like painted falling water.
   */
  private fallColor(i: number, y: number, k: number, z: number, wt: number): number | null {
    const steps = this.cfg.stream.steps;
    for (let s = 0; s < steps.length - 1; s++) {
      const step = steps[s];
      if (z < step.zBelow || z >= step.zBelow + 0.25) continue;
      const lower = this.ground + Math.round(steps[s + 1].level * this.res);
      if (y >= wt - 1) return P.foam; // the crest
      if (y < lower + 2) return hash3(i, y, k) < 0.75 ? P.foam : P.waterSky; // churn where it lands
      if (hash3(i, y, k + 13) < 0.06) return P.foam; // spray flecks
      // Bands run down each column; a band shifts tone now and then on its way down.
      const band = hash3(i, Math.floor((y - lower) / 5), 7);
      return band < 0.16 ? P.foam : band < 0.46 ? P.waterSky : band < 0.74 ? P.waterLight : P.waterMid;
    }
    return null;
  }

  /** Stream water: foam churned up where a fall lands, thinning into aqua, then the usual river. */
  private poolColor(i: number, y: number, k: number, c: number, z: number): number {
    for (const s of this.cfg.stream.steps.slice(0, -1)) {
      const d = (z - s.zBelow - 0.25) / 1.1;
      if (d < 0 || d >= 1) continue;
      return hash3(i, y, k) < 0.85 * (1 - d) ** 1.6 ? P.foam : d < 0.55 ? P.waterSky : P.waterLight;
    }
    const edge = this.streamDist[c] > this.cfg.stream.halfWidth - 0.2;
    return edge ? P.waterLight : valueNoise2(this.colToWorld(i) * 0.8, z * 0.8, 23) < 0.35 ? P.waterDeep : P.water;
  }

  // ---- meshing ------------------------------------------------------------

  private offset(): [number, number, number] {
    return [-this.cfg.size / 2, -this.ground * this.voxel, -this.cfg.size / 2];
  }

  /** Height (tiles) of whatever land lies beyond the detailed grid; set by the far terrain. */
  outsideHeight: (x: number, z: number) => number = () => 0;

  /**
   * Out-of-grid cells count as solid only below the neighbouring far land, so edge walls are
   * hidden where the land continues but still drawn where this terrain stands taller.
   */
  private outsideXZ(i: number, y: number, k: number) {
    if (i >= 0 && k >= 0 && i < this.cols && k < this.cols) return false;
    return (y - this.ground + 0.5) * this.voxel < this.outsideHeight(this.colToWorld(i), this.colToWorld(k));
  }

  buildTerrainMeshes(material: THREE.Material): THREE.Mesh[] {
    const meshes: THREE.Mesh[] = [];
    for (let ck = 0; ck < this.cols; ck += CHUNK)
      for (let ci = 0; ci < this.cols; ci += CHUNK) {
        const mesh = new THREE.Mesh(this.chunkGeometry(ci, ck), material);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        mesh.name = `terrain-${ci}-${ck}`;
        this.chunks.set(`${ci},${ck}`, mesh);
        meshes.push(mesh);
      }
    return meshes;
  }

  private chunkGeometry(ci: number, ck: number) {
    return greedyMesh(this.grid, {
      min: [ci, 0, ck],
      max: [Math.min(ci + CHUNK, this.cols), this.grid.sy, Math.min(ck + CHUNK, this.cols)],
      voxelSize: this.voxel,
      offset: this.offset(),
      occludes: (x, y, z) => this.outsideXZ(x, y, z) || this.grid.get(x, y, z) !== 0,
      skipFaces: { ny: true },
      classify: surfaceClass,
    });
  }

  buildWaterGeometry(): THREE.BufferGeometry {
    return greedyMesh(this.water, {
      min: [0, 0, 0],
      max: [this.cols, this.water.sy, this.cols],
      voxelSize: this.voxel,
      offset: this.offset(),
      occludes: (x, y, z) => this.outsideXZ(x, y, z) || this.water.get(x, y, z) !== 0 || this.grid.get(x, y, z) !== 0,
      skipFaces: { ny: true },
      faceShade: { px: 0.95, nx: 0.95, pz: 0.95, nz: 0.95 },
    });
  }
}
