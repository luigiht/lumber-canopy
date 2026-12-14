import * as THREE from 'three';
import { SPIRE_HOUSE } from '@/config/spireHouse';
import { spireHouse as buildModels, partTag, RUIN_TAG, SPIRE_PIVOT, type SpireLights } from '@/voxel/models/spireHouse';
import { PROP_VOXEL, meshModel } from '@/voxel/greedyMesh';
import { surfaceClass } from '@/voxel/surfaces';
import { meshPart, tagBounds } from './staged';

/**
 * The spire house's meshes as plain arrays, so they can be made off the main thread (see
 * spireHouse.worker.ts): the model is big (1/16-tile voxels over a house 15 tiles across), and
 * rasterising and meshing it takes a second or more, too long to do while the game is drawing.
 */

/** One mesh's buffers (as `greedyMesh` lays them out) and its height range in the group. */
export interface MeshArrays {
  position: Float32Array;
  normal: Float32Array;
  color: Float32Array;
  surf: Float32Array;
  index: Uint16Array | Uint32Array;
  minY: number;
  maxY: number;
}

export interface SpireHouseMeshes {
  /** The weathered old stone, always there. */
  ruin: MeshArrays | null;
  /** The rubble lying in the ruins, cleared by the first stage. */
  debris: MeshArrays;
  /** Per build stage: its solid voxels and its glowing glass (either may be missing). */
  stages: { solid: MeshArrays | null; glow: MeshArrays | null }[];
  lights: SpireLights;
}

function toArrays(geo: THREE.BufferGeometry, minY: number, maxY: number): MeshArrays {
  const a = (name: string) => geo.getAttribute(name).array as Float32Array;
  return { position: a('position'), normal: a('normal'), color: a('color'), surf: a('aSurf'), index: geo.index!.array as Uint16Array | Uint32Array, minY, maxY };
}

/** Builds the model and meshes every part of it. */
export function buildSpireHouseMeshes(): SpireHouseMeshes {
  const m = buildModels();
  const tags = m.tags;
  const bounds = tagBounds(m.grid, tags);
  /**
   * A part's faces are hidden against the ruins and against its own and earlier stages: those are
   * always all there while any of it shows. The ruins only hide against themselves.
   */
  const part = (tag: number, glow: boolean) => {
    const b = bounds.get(tag);
    if (!b) return null;
    const stage = tag >> 1;
    const p = meshPart(
      m.grid,
      (i) => tags[i] === tag,
      b,
      SPIRE_PIVOT,
      glow ? undefined : surfaceClass,
      tag === RUIN_TAG ? (i) => tags[i] === RUIN_TAG : (i) => tags[i] === RUIN_TAG || tags[i] >> 1 <= stage,
    );
    return p && toArrays(p.geo, p.minY, p.maxY);
  };
  const deb = meshModel(m.debris, PROP_VOXEL, surfaceClass);
  deb.computeBoundingBox();
  return {
    ruin: part(RUIN_TAG, false),
    debris: toArrays(deb, deb.boundingBox!.min.y, deb.boundingBox!.max.y),
    stages: SPIRE_HOUSE.stages.map((_, i) => ({ solid: part(partTag(i, false), false), glow: part(partTag(i, true), true) })),
    lights: m.lights,
  };
}

/** The buffers in `meshes`, to hand over from a worker without copying them. */
export function transferables(meshes: SpireHouseMeshes): ArrayBuffer[] {
  const all = [meshes.ruin, meshes.debris, ...meshes.stages.flatMap((s) => [s.solid, s.glow])];
  return all.flatMap((a) => (a ? [a.position, a.normal, a.color, a.surf, a.index].map((b) => b.buffer as ArrayBuffer) : []));
}

/** A geometry from a mesh's buffers. */
export function geometryOf(a: MeshArrays) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(a.color, 3));
  geo.setAttribute('aSurf', new THREE.BufferAttribute(a.surf, 1));
  geo.setIndex(new THREE.BufferAttribute(a.index, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Makes the spire house's meshes on a worker thread where there is one (in the browser), or right
 * here otherwise (Node, or if the worker fails to start).
 */
export function requestSpireHouseMeshes(): Promise<SpireHouseMeshes> {
  if (typeof Worker === 'undefined') return Promise.resolve(buildSpireHouseMeshes());
  return new Promise((resolve) => {
    let worker: Worker;
    const fallback = (why: unknown) => {
      console.warn('[house] worker failed, building on the main thread', why);
      worker?.terminate();
      resolve(buildSpireHouseMeshes());
    };
    try {
      worker = new Worker(new URL('./spireHouse.worker.ts', import.meta.url), { type: 'module' });
    } catch (e) {
      fallback(e);
      return;
    }
    worker.onmessage = (e: MessageEvent<SpireHouseMeshes>) => {
      worker.terminate();
      resolve(e.data);
    };
    worker.onerror = (e) => fallback(e.message);
    worker.postMessage('build');
  });
}
