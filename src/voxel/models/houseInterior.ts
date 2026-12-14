import { PALETTE as P } from '../palette';
import { VoxelModel } from '../VoxelModel';
import { hash3 } from '../rng';
import { GLASS_COLORS, type WallOpening } from './interior';

/*
 * Voxel pieces for the spire house's rooms (1 voxel = 1/16 tile), alongside the cabin's furniture
 * (voxel/models/interior.ts): stone walls with arched windows for the stone storey and the tower,
 * half-timbered walls for the timber storeys and the gallery, flagstone floors, tiered plant benches
 * and stone piers. Walls are `length` long along x and four voxels deep, pivoted at the centre of the
 * base, like the cabin's.
 */

const C = {
  stone: P.stone,
  stoneLight: P.stoneLight,
  stonePale: P.stonePale,
  stoneDark: P.stoneDark,
  plaster: 0xe6dcc6,
  plasterDark: 0xd3c7ac,
  beam: P.walnut,
  beamDark: P.walnutDark,
  frame: P.honey,
  plank: 0xb98552,
  plankLight: 0xcf9a62,
  plankDark: 0x936338,
  plankSeam: 0x6e4527,
  flag: 0xb4ada0,
  flagLight: 0xc6c0b3,
  flagDark: 0x8f897d,
};

/** An opening in a house wall: a cabin wall opening, optionally with a round arched head. */
export interface HouseOpening extends WallOpening {
  arch?: boolean;
}

/** Is (x, y) in the opening, along the wall and up from the floor (in voxels)? */
function inOpening(o: HouseOpening, x: number, y: number) {
  if (x < o.from || x > o.to || y < o.bottom || y > o.top) return false;
  if (!o.arch) return true;
  const r = (o.to - o.from + 1) / 2;
  const cx = (o.from + o.to) / 2;
  const cy = o.top - r;
  return y <= cy || (x - cx) ** 2 + (y - cy) ** 2 <= (r + 0.3) ** 2;
}

/** Cuts the openings: glass with a cross mullion in windows (inside a frame), nothing in doorways. */
function cut(m: VoxelModel, length: number, openings: HouseOpening[], frame: number) {
  const D = 4;
  for (const o of openings) {
    // The frame: a ring one voxel round the opening.
    const ring: HouseOpening = { ...o, from: o.from - 1, to: o.to + 1, bottom: o.bottom - 1, top: o.top + 1 };
    for (let x = ring.from; x <= ring.to; x++)
      for (let y = Math.max(0, ring.bottom); y <= ring.top; y++)
        if (inOpening(ring, x, y) && !inOpening(o, x, y)) for (let z = 0; z < D; z++) m.grid.set(x, y, z, frame);
    const midX = Math.floor((o.from + o.to) / 2);
    const midY = Math.floor((o.bottom + (o.arch ? o.top - (o.to - o.from) / 2 : o.top)) / 2);
    for (let x = o.from; x <= o.to; x++)
      for (let y = o.bottom; y <= o.top; y++) {
        if (!inOpening(o, x, y)) continue;
        for (let z = 0; z < D; z++) {
          if (o.door || z === 0 || z === 3) m.grid.clear(x, y, z);
          else m.grid.set(x, y, z, x === midX || y === midY ? frame : (x + y) % 9 === 0 ? GLASS_COLORS[1] : GLASS_COLORS[0]);
        }
      }
    if (o.door) for (let x = o.from; x <= o.to; x++) m.box(x, 0, 0, x, 0, D - 1, C.plankSeam);
  }
  void length;
}

/** A dressed-stone wall with a darker plinth course, for the stone storey and the tower. */
export function stoneWall(length: number, height: number, openings: HouseOpening[]): VoxelModel {
  const m = new VoxelModel(length, height, 4);
  m.box(0, 0, 0, length - 1, height - 1, 3, (x, y) => {
    if (y < 3) return y === 2 ? C.stoneDark : C.stone;
    const course = Math.floor(y / 4);
    const run = x + course * 7;
    const len = 9 + Math.floor(hash3(course, 1, 7) * 5);
    if (y % 4 === 3 || run % len === 0) return C.stoneDark;
    return [C.stone, C.stoneLight, C.stonePale, C.stoneLight][Math.floor(hash3(Math.floor(run / len), course, 4) * 4)];
  });
  cut(m, length, openings, C.stonePale);
  return m;
}

/** Limewashed panels between dark oak posts, rails and braces, for the timber storeys. */
export function timberWall(length: number, height: number, openings: HouseOpening[]): VoxelModel {
  const m = new VoxelModel(length, height, 4);
  const bay = 24;
  m.box(0, 0, 0, length - 1, height - 1, 3, (x, y, z) => {
    if (z === 3 && hash3(x, y, 2) < 0.06) return C.plasterDark;
    return C.plaster;
  });
  // Posts every bay and at the ends, a sill and a top rail, a mid rail, and braces in the end bays.
  for (let x = 0; x < length; x++) {
    const post = x % bay < 2 || x >= length - 2;
    if (post) m.box(x, 0, 2, x, height - 1, 3, x % bay === 0 ? C.beamDark : C.beam);
  }
  m.box(0, 0, 2, length - 1, 2, 3, C.beamDark);
  m.box(0, height - 3, 2, length - 1, height - 1, 3, C.beam);
  const mid = Math.round(height * 0.45);
  m.box(0, mid, 3, length - 1, mid + 1, 3, C.beam);
  for (let y = 3; y < height - 3; y++) {
    const t = (y - 3) / (height - 6);
    const a = Math.round(t * (bay - 2)) + 2;
    m.box(a, y, 3, a + 1, y, 3, C.beamDark);
    m.box(length - 1 - a - 1, y, 3, length - 1 - a, y, 3, C.beamDark);
  }
  cut(m, length, openings, C.frame);
  return m;
}

/** A floor of big flagstones, `w` × `d` voxels and four deep (the hall, the tower and the vestibule). */
export function flagstones(w: number, d: number): VoxelModel {
  const m = new VoxelModel(w, 4, d);
  m.box(0, 0, 0, w - 1, 3, d - 1, (x, _y, z) => {
    const row = Math.floor(z / 10);
    const off = row % 2 ? 6 : 0;
    if (z % 10 === 9 || (x + off) % 12 === 11) return C.flagDark;
    return [C.flag, C.flagLight, C.flag][Math.floor(hash3(Math.floor((x + off) / 12), row, 2) * 3)];
  });
  return m;
}

/** A plank floor, `w` × `d` voxels (the upper storeys and the gallery), with joists underneath. */
export function plankFloor(w: number, d: number): VoxelModel {
  const m = new VoxelModel(w, 4, d);
  m.box(0, 0, 0, w - 1, 3, d - 1, (x, y, z) => {
    if (y === 0) return x % 24 < 3 ? C.beamDark : C.plankDark;
    const row = Math.floor(z / 6);
    const off = (row * 23) % 40;
    if (z % 6 === 5 || (x + off) % 40 === 0) return C.plankSeam;
    return [C.plank, C.plankLight, C.plankDark][Math.floor(hash3(Math.floor((x + off) / 40), row, 3) * 3)];
  });
  return m;
}

/** Top of a plant bench, in voxels. */
export const BENCH_TOP = 12;
/**
 * A long tiered plant bench, `length` voxels long and ten deep: a slatted top on trestle legs, a
 * lower shelf with spare pots and a watering can.
 */
export function plantBench(length: number): VoxelModel {
  const D = 10;
  const m = new VoxelModel(length, BENCH_TOP, D);
  m.box(0, BENCH_TOP - 2, 0, length - 1, BENCH_TOP - 1, D - 1, (x, y, z) => (y === BENCH_TOP - 1 ? (z % 3 === 2 ? C.plankSeam : x % 9 === 0 ? C.plankDark : C.plankLight) : C.plankDark));
  for (let x = 1; x < length - 1; x += Math.max(10, Math.floor((length - 3) / 3))) for (const z of [1, D - 2]) m.box(x, 0, z, x + 1, BENCH_TOP - 3, z, C.plankDark);
  for (const z of [1, D - 2]) m.box(length - 3, 0, z, length - 2, BENCH_TOP - 3, z, C.plankDark);
  m.box(1, 3, 1, length - 2, 3, D - 2, (x) => (x % 3 === 0 ? C.plankSeam : C.plank));
  for (let x = 4; x < length - 8; x += 11) {
    m.box(x, 4, 3, x + 3, 6, 6, P.terracottaDark);
    m.box(x, 7, 3, x + 3, 7, 6, P.terracotta);
  }
  m.box(length - 8, 4, 3, length - 5, 6, 6, 0x365956);
  m.box(length - 7, 7, 4, length - 6, 7, 5, 0x4d7a76);
  return m;
}

/** A plain block of masonry: the thick wall either side of the vestibule. */
export function pier(w: number, h: number, d: number): VoxelModel {
  const m = new VoxelModel(w, h, d);
  m.box(0, 0, 0, w - 1, h - 1, d - 1, (x, y, z) => {
    const course = Math.floor(y / 4);
    if (y % 4 === 3) return C.stoneDark;
    return [C.stone, C.stoneLight, C.stonePale][Math.floor(hash3(Math.floor((x + z + course * 7) / 10), course, 8) * 3)];
  });
  return m;
}
