import * as THREE from 'three';
import { WORLD, type Placement, type ScatterRule, type WorldConfig } from '@/config/world';
import { MODELS, type ModelDef, type ModelKey } from '@/voxel/models';
import { greedyMesh, PROP_VOXEL, type VoxelSource } from '@/voxel/greedyMesh';
import { CANOPY_COLORS, Surf, surfaceClass } from '@/voxel/surfaces';
import { VoxelModel } from '@/voxel/VoxelModel';
import { hash3, makeRng, type Rng } from '@/voxel/rng';
import { Mat, roadDist, type Terrain } from './terrain';
import { ARRIVAL, DECOR_SLOTS, GROUND_LANTERNS, STATIONS, type StationDef } from '@/config/stations';
import type { FarTerrain } from './farTerrain';
import { CABIN } from '@/config/cabin';
import { GREENHOUSE, GREENHOUSE_RECT } from '@/config/greenhouse';

/** One placed prop. Kept so later milestones can chop trees, mine rocks, etc. by id. */
export interface PropInstance {
  id: number;
  model: ModelKey;
  variant: number;
  x: number;
  y: number;
  z: number;
  rot: number;
  /** Index inside the InstancedMesh that draws it. */
  slot: number;
}

/** Ground queries spanning the detailed terrain and the far ring. */
export class Ground {
  constructor(
    readonly terrain: Terrain,
    readonly far: FarTerrain,
  ) {}
  inDetail(x: number, z: number) {
    return this.terrain.colAt(x, z) >= 0;
  }
  heightAt(x: number, z: number) {
    return this.inDetail(x, z) ? this.terrain.heightAt(x, z) : this.far.heightAt(x, z);
  }
}

/**
 * Generates every model variant once, greedy-meshes it, and draws all placements of that
 * variant through a single InstancedMesh.
 */
export interface PropMaterials {
  /** Season-aware scenery material. */
  scenery: THREE.Material;
  /** Broadleaf canopies: the same, plus leaves that thin out and fall. */
  canopy: THREE.Material;
  /** Shadow pass for the canopies, so bare trees cast bare shadows. */
  canopyDepth: THREE.Material;
}

export class Props {
  readonly group = new THREE.Group();
  readonly instances: PropInstance[] = [];
  readonly meshes = new Map<string, THREE.InstancedMesh>();
  /** Broadleaf canopies: centre, height and radius, for falling leaves. */
  readonly canopies: { x: number; y: number; z: number; r: number }[] = [];

  constructor(ground: Ground, materials: PropMaterials, cfg: WorldConfig = WORLD) {
    const terrain = ground.terrain;
    const rng = makeRng(cfg.seed);
    // The valley makes room for its cabin, stations and the rest; other areas list their own spots.
    const valley = cfg.valley !== false;
    // Structures claim their footprint first; nothing else may overlap them.
    const keepOut: { distance(x: number, z: number, model?: ModelKey): number }[] = cfg.placements
      .filter((p) => (MODELS[p.model] as ModelDef).structure)
      .map(footprint);
    // The cabin site is reserved too, so nothing grows through the floor once it's built.
    const k = CABIN.keepOut;
    if (valley)
      keepOut.push({
        distance: (x: number, z: number) =>
          Math.hypot(Math.max(0, k.minX - x, x - k.maxX), Math.max(0, k.minZ - z, z - k.maxZ)),
      });
    // Stations, plant slots and the taxi drop-off get room to stand and walk around. (The greenhouse
    // came later: its plot is cleared after the random layout instead, see `onPlot` below. The canoe
    // jetty came later still, on the bank where nothing stood; it's left out so the layout stays as it was.)
    const outdoor = valley
      ? STATIONS.filter(
          (s) => !s.area && s.kind !== 'fishing' && s.kind !== 'door' && s.kind !== 'greenhouse' && s.kind !== 'jetty',
        )
      : [];
    // A station's ground and the spot where the player stands beside it.
    const stationClear = (s: { kind: StationDef['kind']; x: number; z: number; spot: [number, number] }) => [
      // Seed trees are broadleaf placements themselves: only the spot beside the trunk is kept clear.
      ...(s.kind === 'tree' ? [] : [{ x: s.x, z: s.z, r: s.kind === 'field' ? 1.6 : 1.0 }]),
      { x: s.spot[0], z: s.spot[1], r: 0.5, except: s.kind === 'tree' ? ('broadleaf' as ModelKey) : undefined },
    ];
    const spots = valley
      ? [
          // Outdoor stations only (the bridge and cabin door are part of their structures). A station that
          // moved keeps its old site clear here, so the random layout below comes out exactly as before.
          ...outdoor.flatMap((s) => stationClear(s.laidOutAt ? { ...s, ...s.laidOutAt } : s)),
          ...DECOR_SLOTS.filter((d) => !d.interior).map((d) => ({ x: d.x, z: d.z, r: 0.45 })),
          ...GROUND_LANTERNS.map((l) => ({ x: l.x, z: l.z, r: 0.35 })),
          { x: ARRIVAL.spawn.x, z: ARRIVAL.spawn.z, r: 1.2 },
        ]
      : (cfg.keepClear ?? []);
    for (const sp of spots)
      keepOut.push({
        distance: (x: number, z: number, model?: ModelKey) =>
          'except' in sp && sp.except === model ? Infinity : Math.max(0, Math.hypot(x - sp.x, z - sp.z) - sp.r),
      });
    const clear = (p: Placement) => {
      const def = MODELS[p.model] as ModelDef;
      const reach = def.clearance;
      // Anything solid, or tall enough to hide the road, stays off the road and the bridge path.
      if ((def.collide || def.castShadow) && roadDist(cfg, p.x, p.z) < reach + 0.2) return false;
      return keepOut.every((r) => r.distance(p.x, p.z, p.model) >= reach + 0.15);
    };
    const placed: Placement[] = cfg.placements.filter((p) => {
      if ((MODELS[p.model] as ModelDef).structure || clear(p)) return true;
      console.warn(`[props] ${p.model} at (${p.x}, ${p.z}) overlaps a structure and was skipped`);
      return false;
    });
    const spaced = new SpacingGrid();
    for (const p of placed) spaced.add(p.x, p.z, (MODELS[p.model] as ModelDef).structure ? 0 : 1.1);
    const farDetailRng = makeRng(cfg.seed + 8191);
    for (const rule of cfg.scatter) {
      const extra = rule.zone === 'farStreamBank' || rule.zone === 'farMeadow';
      placed.push(...scatter(rule, ground, extra ? farDetailRng : rng, spaced, clear));
    }

    // Assign variants and group by mesh.
    const byKey = new Map<string, PropInstance[]>();
    // At a moved station's new site, scenery in its way is left out (after the random draws, so
    // nothing else changes).
    const moved = outdoor.filter((s) => s.laidOutAt).flatMap(stationClear);
    // The same goes for the greenhouse plot (all but the log pile it replaces) and the spot the player builds it from.
    const plot = GREENHOUSE_RECT;
    const onPlot = (p: Placement) => {
      if (!valley || p.model === 'logPile') return false;
      const reach = ((MODELS[p.model] as ModelDef).collide ?? 0) + 0.2;
      const d = Math.hypot(Math.max(0, plot.minX - p.x, p.x - plot.maxX), Math.max(0, plot.minZ - p.z, p.z - plot.maxZ));
      return d < reach || Math.hypot(p.x - GREENHOUSE.workSpot.x, p.z - GREENHOUSE.workSpot.z) < reach + 0.4;
    };
    const inTheWay = (p: Placement) => {
      const def = MODELS[p.model] as ModelDef;
      return !def.structure && (onPlot(p) || moved.some((c) => Math.hypot(p.x - c.x, p.z - c.z) - c.r < def.clearance + 0.15));
    };
    placed.forEach((p, id) => {
      const def: ModelDef = MODELS[p.model];
      const variant = p.variant ?? Math.floor(rng() * def.variants);
      const rot = p.rot ?? Math.floor(rng() * 4);
      if (inTheWay(p)) return;
      const y = p.model === 'bridge' ? this.bridgeY(terrain, p) : ground.heightAt(p.x, p.z) + (p.lift ?? 0);
      const inst: PropInstance = { id, model: p.model, variant, x: p.x, y, z: p.z, rot, slot: 0 };
      const key = `${p.model}:${variant}`;
      const list = byKey.get(key) ?? [];
      inst.slot = list.length;
      list.push(inst);
      byKey.set(key, list);
      this.instances.push(inst);
    });

    for (const [key, list] of byKey) {
      const [model, v] = key.split(':') as [ModelKey, string];
      const def: ModelDef = MODELS[model];
      const vm = def.factory(makeRng(cfg.seed * 977 + hashKey(model) * 31 + Number(v)));
      const vs = def.voxelSize ?? PROP_VOXEL;
      // Broadleaf trees mesh their canopy apart from the wood, so the leaves can turn and fall.
      const parts: [string, THREE.BufferGeometry, THREE.Material][] =
        model === 'broadleaf'
          ? [
              [key, meshPart(vm, vs, (c) => !CANOPY_COLORS.has(c)), materials.scenery],
              [`${key}:canopy`, meshPart(vm, vs, (c) => CANOPY_COLORS.has(c)), materials.canopy],
            ]
          : [[key, meshPart(vm, vs, undefined, model === 'bush' ? shrubClass : surfaceClass), materials.scenery]];
      if (model === 'broadleaf') {
        const g = vm.grid;
        for (const inst of list) this.canopies.push({ x: inst.x, y: inst.y + g.sy * vs * 0.75, z: inst.z, r: g.sx * vs * 0.3 });
      }
      for (const [name, geo, material] of parts) {
        if (!def.lod) {
          this.addMesh(name, geo, material, list, def, materials);
          continue;
        }
        // One mesh per map cell, so the camera skips cells it can't see. Trees out in the mist also
        // get a half-resolution copy, shown while their full-detail voxels are too small to make out.
        const cells = new Map<string, { near: PropInstance[]; far: PropInstance[] }>();
        const mistFrom = cfg.mist.near + 2;
        for (const inst of list) {
          const cell = `${Math.floor(inst.x / LOD_CELL)},${Math.floor(inst.z / LOD_CELL)}`;
          const c = cells.get(cell) ?? { near: [], far: [] };
          (Math.hypot(inst.x, inst.z) > mistFrom ? c.far : c.near).push(inst);
          cells.set(cell, c);
        }
        const lowGeo = meshPart(halve(vm), vs * 2);
        for (const [cell, c] of cells) {
          if (c.near.length) this.addMesh(`${name}@${cell}`, geo, material, c.near, def, materials);
          if (!c.far.length) continue;
          this.farHigh.push(this.addMesh(`${name}@${cell}:far`, geo, material, c.far, def, materials));
          const low = this.addMesh(`${name}@${cell}:low`, lowGeo, material, c.far, def, materials);
          low.visible = false;
          this.farLow.push(low);
        }
      }
    }
  }

  /** Far trees with full and half-resolution meshes, and which of them is showing. */
  private readonly farHigh: THREE.InstancedMesh[] = [];
  private readonly farLow: THREE.InstancedMesh[] = [];
  private lowDetail = false;

  /**
   * Picks the far trees' detail from how many screen pixels one prop voxel covers. Below about one
   * and a half the full-detail voxels blur together, so the half-resolution copy looks the same.
   */
  setDetail(pxPerVoxel: number) {
    // A little hysteresis so the trees don't flicker between the two at the threshold.
    const low = pxPerVoxel < LOD_PX * (this.lowDetail ? 1.1 : 0.9);
    if (low === this.lowDetail) return;
    this.lowDetail = low;
    for (const m of this.farHigh) m.visible = !low;
    for (const m of this.farLow) m.visible = low;
  }

  /** Draws `list` with one InstancedMesh, slots in list order. */
  private addMesh(
    name: string,
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    list: PropInstance[],
    def: ModelDef,
    materials: PropMaterials,
  ) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const up = new THREE.Vector3(0, 1, 0);
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((inst, i) => {
      q.setFromAxisAngle(up, (inst.rot * Math.PI) / 2);
      m.compose(new THREE.Vector3(inst.x, inst.y, inst.z), q, one);
      mesh.setMatrixAt(i, m);
      inst.slot = i;
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = def.castShadow;
    mesh.receiveShadow = true;
    if (material === materials.canopy) mesh.customDepthMaterial = materials.canopyDepth;
    mesh.name = name;
    this.meshes.set(name, mesh);
    this.group.add(mesh);
    return mesh;
  }

  /** Scales one placed prop about its anchor: 1 as placed, 0 gone (the log pile, as it's cleared away). */
  setScale(inst: PropInstance, scale: number) {
    const mesh = this.meshes.get(`${inst.model}:${inst.variant}`);
    if (!mesh) return;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (inst.rot * Math.PI) / 2);
    mesh.setMatrixAt(inst.slot, new THREE.Matrix4().compose(new THREE.Vector3(inst.x, inst.y, inst.z), q, new THREE.Vector3(scale, scale, scale)));
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** The bridge rests on whichever bank is higher. */
  private bridgeY(terrain: Terrain, p: Placement) {
    return Math.max(terrain.heightAt(p.x - 1.5, p.z), terrain.heightAt(p.x + 1.5, p.z)) - 1 / 16 + (p.lift ?? 0);
  }
}

/** Side of the map cells that level-of-detail models are drawn in, in tiles. */
const LOD_CELL = 24;
/** Screen pixels per prop voxel below which far trees show their half-resolution copy. */
const LOD_PX = 1.5;

/**
 * The same model at half the resolution: each 2×2×2 block becomes one voxel if at least three of
 * its eight are filled, in the block's most common colour. Keeps the silhouette and the colours.
 */
function halve(model: VoxelModel): VoxelModel {
  const g = model.grid;
  const p = model.pivot;
  const out = new VoxelModel(Math.ceil(g.sx / 2), Math.ceil(g.sy / 2), Math.ceil(g.sz / 2), { x: p.x / 2, y: p.y / 2, z: p.z / 2 });
  const counts = new Map<number, number>();
  for (let y = 0; y < out.grid.sy; y++)
    for (let z = 0; z < out.grid.sz; z++)
      for (let x = 0; x < out.grid.sx; x++) {
        counts.clear();
        let filled = 0;
        let best = 0;
        let bestCount = 0;
        for (let d = 0; d < 8; d++) {
          const c = g.get(x * 2 + (d & 1), y * 2 + ((d >> 1) & 1), z * 2 + (d >> 2));
          if (!c) continue;
          filled++;
          const n = (counts.get(c) ?? 0) + 1;
          counts.set(c, n);
          if (n > bestCount) {
            best = c;
            bestCount = n;
          }
        }
        if (filled >= 3) out.grid.set(x, y, z, best);
      }
  return out;
}

/** Greedy-meshes the voxels of a model whose colour passes `keep` (all of them by default), tagged by surface kind. */
function meshPart(model: VoxelModel, voxelSize: number, keep?: (color: number) => boolean, classify = surfaceClass) {
  const g = model.grid;
  const src: VoxelSource = keep
    ? {
        get: (x, y, z) => {
          const c = g.get(x, y, z);
          return c && keep(c & 0xffffff) ? c : 0;
        },
      }
    : g;
  return greedyMesh(src, {
    min: [0, 0, 0],
    max: [g.sx, g.sy, g.sz],
    voxelSize,
    offset: [-model.pivot.x * voxelSize, -model.pivot.y * voxelSize, -model.pivot.z * voxelSize],
    classify,
  });
}

/** Bushes borrow the broadleaf's light leaf colour for their tops; they turn as shrubs, not as tree canopies. */
const shrubClass = (c: number) => {
  const k = surfaceClass(c);
  return k === Surf.Leaf ? Surf.Shrub : k;
};

function hashKey(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Bucketed points for fast "is anything too close?" checks while scattering. */
class SpacingGrid {
  private readonly cells = new Map<number, { x: number; z: number; r: number }[]>();
  private readonly size = 2;
  private key(ci: number, ck: number) {
    return (ci + 512) * 4096 + (ck + 512);
  }
  add(x: number, z: number, r: number) {
    const k = this.key(Math.floor(x / this.size), Math.floor(z / this.size));
    const list = this.cells.get(k) ?? [];
    list.push({ x, z, r });
    this.cells.set(k, list);
  }
  /** True when a neighbour is closer than `limit(neighbour radius)`. */
  blocked(x: number, z: number, limit: (r: number) => number) {
    const ci = Math.floor(x / this.size);
    const ck = Math.floor(z / this.size);
    for (let dk = -1; dk <= 1; dk++)
      for (let di = -1; di <= 1; di++) {
        const list = this.cells.get(this.key(ci + di, ck + dk));
        if (list) for (const s of list) if (Math.hypot(s.x - x, s.z - z) < limit(s.r)) return true;
      }
    return false;
  }
}

/** Half-extent of the square a rule samples positions from. */
function sampleHalf(rule: ScatterRule, cfg: WorldConfig) {
  switch (rule.zone) {
    case 'outerForest':
    case 'outerMeadow':
      return cfg.size / 2 - 0.3;
    case 'ledge':
      return cfg.playSize / 2 + 3;
    case 'farForest':
    case 'farStreamBank':
    case 'farMeadow':
      return cfg.mist.far + 2;
    default:
      return cfg.playSize / 2 - 0.5;
  }
}

/** Trees in front of the clearing would hide it, so the front side stays sparse. */
function frontSparse(x: number, z: number, keep: number) {
  if (x + z < 4) return true;
  if (x + z > 24) return false;
  return hash3(Math.floor(x * 7), 17, Math.floor(z * 7)) < keep;
}

function inZone(rule: ScatterRule, g: Ground, x: number, z: number): boolean {
  const t = g.terrain;
  const cfg = t.cfg;
  const hw = cfg.stream.halfWidth;
  const playHalf = cfg.playSize / 2;
  const cheb = Math.max(Math.abs(x), Math.abs(z));

  if (rule.zone === 'farForest' || rule.zone === 'farStreamBank' || rule.zone === 'farMeadow') {
    if (g.inDetail(x, z) || Math.hypot(x, z) > cfg.mist.far + 2) return false;
    const sd = g.far.streamDistAt(x, z);
    if (rule.zone === 'farStreamBank')
      return g.far.isBankGround(x, z) && sd > hw + 0.05 && sd < hw + 1.5 && roadDist(cfg, x, z) > 0.5;
    if (rule.zone === 'farMeadow')
      return g.far.isOpenGround(x, z) && sd > hw + 0.3 && roadDist(cfg, x, z) > 0.3;
    return (
      g.far.isOpenGround(x, z) &&
      sd > hw + 1.2 &&
      roadDist(cfg, x, z) > 1.1 &&
      frontSparse(x, z, 0.35)
    );
  }

  // Nothing grows where the greenhouse path will run, so it appears clear when the greenhouse is done.
  if (t.onGreenhousePath(x, z, 0.35)) return false;
  const mat = t.matAt(x, z);
  const sd = t.streamDistAt(x, z);
  const e = t.clearingAt(x, z);
  const nearEdge = cheb > playHalf - 2.2;
  switch (rule.zone) {
    case 'forestBack':
      return mat === Mat.Grass && e > 1.45 && sd > hw + 0.9 && (x + z < -6.5 || x - z < -15 || (x - z > 15 && z < -6));
    case 'forestEdges':
      return mat === Mat.Grass && e > 1.3 && sd > hw + 0.8 && nearEdge && !(x + z < -6.5);
    case 'clearingRim':
      return mat === Mat.Grass && e > 1.05 && e < 1.55 && sd > hw + 0.6;
    case 'streamBank':
      return (mat === Mat.Grass || mat === Mat.Bank) && sd > hw + 0.05 && sd < hw + 1.0 && t.heightAt(x, z) === 0;
    case 'anywhereGrass':
      return mat === Mat.Grass && sd > hw + 0.3;
    case 'ledge':
      return mat === Mat.Rock && sd > hw + 0.1 && sd < hw + 1.8;
    case 'outerForest':
      return cheb > playHalf + 0.6 && mat === Mat.Grass && sd > hw + 0.9 && frontSparse(x, z, 0.25);
    case 'outerMeadow':
      return cheb > playHalf + 0.3 && mat === Mat.Grass && sd > hw + 0.3;
    case 'lakeForest':
      // Back from the water and out of the market clearing; thin towards the camera so the lake shows.
      return mat === Mat.Grass && sd > hw + 1.6 && e > 1.5 && frontSparse(x + 6, z + 6, 0.3);
  }
}

/** Axis-aligned footprint of a structure placement, from its voxel model's size and rotation. */
function footprint(p: Placement) {
  const def: ModelDef = MODELS[p.model];
  const g = def.factory(makeRng(0)).grid;
  const vs = def.voxelSize ?? 1 / 16;
  const quarter = ((p.rot ?? 0) % 2) !== 0;
  const hx = ((quarter ? g.sz : g.sx) * vs) / 2;
  const hz = ((quarter ? g.sx : g.sz) * vs) / 2;
  return {
    /** Distance from (x,z) to the footprint rectangle; 0 inside it. */
    distance(x: number, z: number) {
      const dx = Math.max(0, Math.abs(x - p.x) - hx);
      const dz = Math.max(0, Math.abs(z - p.z) - hz);
      return Math.hypot(dx, dz);
    },
  };
}

function scatter(rule: ScatterRule, g: Ground, rng: Rng, spaced: SpacingGrid, clear: (p: Placement) => boolean): Placement[] {
  const out: Placement[] = [];
  const half = sampleHalf(rule, g.terrain.cfg);
  let attempts = 0;
  while (out.length < rule.count && attempts++ < rule.count * 60) {
    const x = (rng() * 2 - 1) * half;
    const z = (rng() * 2 - 1) * half;
    if (!inZone(rule, g, x, z) || !clear({ model: rule.model, x, z })) continue;
    if (rule.spacing > 0) {
      if (spaced.blocked(x, z, (r) => Math.max(rule.spacing, r))) continue;
      spaced.add(x, z, rule.spacing);
    } else if (spaced.blocked(x, z, (r) => r * 0.5)) continue;
    out.push({ model: rule.model, x, z });
  }
  return out;
}
