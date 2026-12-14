import * as THREE from 'three';
import { greedyMesh, PROP_VOXEL } from '@/voxel/greedyMesh';
import type { VoxelGrid, VoxelModel } from '@/voxel/VoxelModel';

const V = PROP_VOXEL;

export type BuildPhase = 'plot' | 'building' | 'done';

export interface BuildStage {
  id: string;
  name: string;
  seconds: number;
  meshes: THREE.Mesh[];
  plane: THREE.Plane;
  minY: number;
  maxY: number;
}

/** Meshes only the occupied part of a model, positioned so its pivot sits at the origin. */
export function meshTight(model: VoxelModel, classify?: (color: number) => number) {
  const g = model.grid;
  const min = [g.sx, g.sy, g.sz];
  const max = [0, 0, 0];
  for (let y = 0; y < g.sy; y++)
    for (let z = 0; z < g.sz; z++)
      for (let x = 0; x < g.sx; x++)
        if (g.data[x + g.sx * (z + g.sz * y)]) {
          min[0] = Math.min(min[0], x);
          min[1] = Math.min(min[1], y);
          min[2] = Math.min(min[2], z);
          max[0] = Math.max(max[0], x + 1);
          max[1] = Math.max(max[1], y + 1);
          max[2] = Math.max(max[2], z + 1);
        }
  if (max[0] === 0) return null;
  const geo = greedyMesh(g, {
    min: min as [number, number, number],
    max: max as [number, number, number],
    voxelSize: V,
    offset: [-model.pivot.x * V, -model.pivot.y * V, -model.pivot.z * V],
    classify,
  });
  return { geo, minY: min[1] * V, maxY: max[1] * V };
}

/** Parts of a shared grid are meshed in cubes this many cells across, skipping cubes they're not in. */
const CHUNK = 32;
const chunkKey = (cx: number, cy: number, cz: number) => cx + 1024 * (cz + 1024 * cy);

/** A part's extent in a shared grid, in cells (`min` inclusive, `max` exclusive), and the chunks it's in. */
export interface CellBounds {
  min: [number, number, number];
  max: [number, number, number];
  chunks: Set<number>;
}

/**
 * Meshes one part of a shared grid (the voxels `keep` accepts, by index), positioned so `pivot` sits
 * at the origin. `bounds` (from `tagBounds`) says where it is. Faces against the grid's other parts
 * are kept, since those may not be showing, unless `hides` says that neighbour (by index) is always
 * there whenever this part is.
 */
export function meshPart(
  g: VoxelGrid,
  keep: (index: number) => boolean,
  bounds: CellBounds,
  pivot: { x: number; y: number; z: number },
  classify?: (color: number) => number,
  hides: (index: number) => boolean = keep,
) {
  const { min, max } = bounds;
  if (max[0] <= min[0]) return null;
  const src = {
    get: (x: number, y: number, z: number) => {
      if (!g.inBounds(x, y, z)) return 0;
      const i = g.index(x, y, z);
      return keep(i) ? g.data[i] : 0;
    },
  };
  const occludes = (x: number, y: number, z: number) => {
    if (!g.inBounds(x, y, z)) return false;
    const i = g.index(x, y, z);
    return g.data[i] !== 0 && hides(i);
  };
  // Only the chunks the part is in: a big part (a roof over the whole house) is mostly air.
  const geos: THREE.BufferGeometry[] = [];
  const offset: [number, number, number] = [-pivot.x * V, -pivot.y * V, -pivot.z * V];
  for (const key of bounds.chunks) {
    const cx = key % 1024;
    const cz = Math.floor(key / 1024) % 1024;
    const cy = Math.floor(key / (1024 * 1024));
    const lo: [number, number, number] = [Math.max(min[0], cx * CHUNK), Math.max(min[1], cy * CHUNK), Math.max(min[2], cz * CHUNK)];
    const hi: [number, number, number] = [
      Math.min(max[0], (cx + 1) * CHUNK),
      Math.min(max[1], (cy + 1) * CHUNK),
      Math.min(max[2], (cz + 1) * CHUNK),
    ];
    geos.push(greedyMesh(src, { min: lo, max: hi, voxelSize: V, offset, classify, occludes }));
  }
  return { geo: concatGeometries(geos), minY: (min[1] - pivot.y) * V, maxY: (max[1] - pivot.y) * V };
}

/** Each tag's extent in a shared grid of parts (one pass over it); tags with no voxels are absent. */
export function tagBounds(g: VoxelGrid, tags: Uint8Array) {
  const out = new Map<number, CellBounds>();
  for (let y = 0; y < g.sy; y++)
    for (let z = 0; z < g.sz; z++)
      for (let x = 0; x < g.sx; x++) {
        const i = x + g.sx * (z + g.sz * y);
        if (!g.data[i]) continue;
        let b = out.get(tags[i]);
        if (!b) out.set(tags[i], (b = { min: [x, y, z], max: [x + 1, y + 1, z + 1], chunks: new Set() }));
        if (x < b.min[0]) b.min[0] = x;
        if (z < b.min[2]) b.min[2] = z;
        if (x + 1 > b.max[0]) b.max[0] = x + 1;
        if (y + 1 > b.max[1]) b.max[1] = y + 1;
        if (z + 1 > b.max[2]) b.max[2] = z + 1;
        b.chunks.add(chunkKey(Math.floor(x / CHUNK), Math.floor(y / CHUNK), Math.floor(z / CHUNK)));
      }
  return out;
}

/** Joins meshes from `greedyMesh` (same attributes) into one. */
function concatGeometries(geos: THREE.BufferGeometry[]) {
  const names = ['position', 'normal', 'color', 'aSurf'];
  let verts = 0;
  let idx = 0;
  for (const g of geos) {
    verts += g.attributes.position.count;
    idx += g.index!.count;
  }
  const out = new THREE.BufferGeometry();
  for (const name of names) {
    const size = geos[0].attributes[name].itemSize;
    const arr = new Float32Array(verts * size);
    let o = 0;
    for (const g of geos) {
      const a = g.attributes[name].array as Float32Array;
      arr.set(a, o);
      o += a.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  const index = verts > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
  let o = 0;
  let base = 0;
  for (const g of geos) {
    const a = g.index!.array;
    for (let k = 0; k < a.length; k++) index[o++] = a[k] + base;
    base += g.attributes.position.count;
    g.dispose();
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Something built in stages on site (the cabin, the greenhouse): it starts as a marked-out plot;
 * once building begins, each stage rises one voxel layer at a time (a clipping plane sweeping upward)
 * while the lumberjack works there. Each stage's meshes need their own materials, since the clipping
 * plane belongs to the material.
 */
export abstract class StagedBuild {
  readonly group = new THREE.Group();
  phase: BuildPhase = 'plot';
  stageIndex = 0;
  stageT = 0;
  readonly stages: BuildStage[] = [];

  /** Adds an empty stage; fill it with `addStageMesh`. */
  protected addStage(cfg: { id: string; name: string; seconds: number }): BuildStage {
    const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), -1e3);
    const stage: BuildStage = { ...cfg, meshes: [], plane, minY: Infinity, maxY: -Infinity };
    this.stages.push(stage);
    return stage;
  }

  /** Adds a mesh to a stage: hidden until the stage is built, and clipped by the stage's rising plane. */
  protected addStageMesh(stage: BuildStage, part: { geo: THREE.BufferGeometry; minY: number; maxY: number }, material: THREE.Material) {
    material.clippingPlanes = [stage.plane];
    material.clipShadows = true;
    const mesh = new THREE.Mesh(part.geo, material);
    mesh.receiveShadow = true;
    mesh.visible = false;
    stage.minY = Math.min(stage.minY, part.minY);
    stage.maxY = Math.max(stage.maxY, part.maxY);
    stage.meshes.push(mesh);
    this.group.add(mesh);
    return mesh;
  }

  get stage() {
    return this.stages[Math.min(this.stageIndex, this.stages.length - 1)];
  }

  /** Overall progress 0..1, weighted by each stage's work time. */
  get progress() {
    const total = this.stages.reduce((s, st) => s + st.seconds, 0);
    let done = 0;
    for (let i = 0; i < this.stageIndex && i < this.stages.length; i++) done += this.stages[i].seconds;
    if (this.phase === 'building') done += this.stage.seconds * this.stageT;
    return this.phase === 'done' ? 1 : done / total;
  }

  start() {
    if (this.phase !== 'plot') return;
    this.phase = 'building';
    this.onStart();
    this.reveal(this.stages[0], 0);
  }

  /** Jumps straight to a saved state: earlier stages finished, the current one partly built. */
  restore(phase: BuildPhase, stageIndex: number, stageT: number) {
    if (phase === 'plot') return;
    this.phase = phase;
    this.onStart();
    const upTo = phase === 'done' ? this.stages.length : Math.max(0, Math.min(stageIndex, this.stages.length));
    for (let i = 0; i < upTo; i++) {
      this.finish(this.stages[i]);
      this.onStageDone(i);
    }
    this.stageIndex = upTo;
    this.stageT = phase === 'building' ? Math.max(0, Math.min(0.999, stageT)) : 0;
    if (phase === 'building') this.reveal(this.stage, this.stageT);
  }

  /** Moves the work forward while the player is on site, at `speed` (hammer level). */
  protected advance(dt: number, working: boolean, speed: number) {
    if (this.phase !== 'building' || !working) return;
    const stage = this.stage;
    this.stageT += (dt * speed) / stage.seconds;
    if (this.stageT >= 1) {
      this.finish(stage);
      this.onStageDone(this.stageIndex);
      this.stageIndex++;
      this.stageT = 0;
      if (this.stageIndex >= this.stages.length) this.phase = 'done';
      else this.reveal(this.stage, 0);
    } else this.reveal(stage, this.stageT);
  }

  /** Building has begun (or a saved build was restored). */
  protected onStart() {}

  /** Stage `index` is finished (also called for each finished stage of a restored build). */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  protected onStageDone(index: number) {}

  /** Clip a stage so only voxel layers up to `t` (0..1) of its height show. */
  private reveal(stage: BuildStage, t: number) {
    const layers = Math.round((stage.maxY - stage.minY) / V);
    const shown = Math.ceil(t * layers);
    stage.plane.constant = this.group.position.y + stage.minY + shown * V + 1e-4;
    for (const m of stage.meshes) m.visible = shown > 0;
  }

  private finish(stage: BuildStage) {
    for (const m of stage.meshes) {
      m.visible = true;
      (m.material as THREE.Material).clippingPlanes = null;
      (m.material as THREE.Material).needsUpdate = true;
    }
  }
}
