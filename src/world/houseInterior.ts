import * as THREE from 'three';
import { meshModel } from '@/voxel/greedyMesh';
import type { VoxelModel } from '@/voxel/VoxelModel';
import {
  armchair,
  bookshelf,
  chair,
  coffeeTable,
  fireplace,
  lowBookshelf,
  plantStand,
  railing,
  rug,
  saucer,
  sideboard,
  smallTable,
  sofa,
  stairs,
  table,
  tableLamp,
  wallShelf,
  GLASS_COLORS,
} from '@/voxel/models/interior';
import { flagstones, pier, plankFloor, plantBench, stoneWall, timberWall, type HouseOpening } from '@/voxel/models/houseInterior';
import { plantVariant, pottedPlant, potStyleFor } from '@/voxel/models/stations';
import { Surf } from '@/voxel/surfaces';
import { toonMaterial } from '@/engine/toon';
import {
  HOUSE_FLOOR_Y,
  HOUSE_FURNITURE as F,
  HOUSE_PIERS,
  HOUSE_ROOMS,
  HOUSE_SLOTS,
  HOUSE_STAIRS,
  HOUSE_STAND,
  HOUSE_WALL_H,
  HOUSE_WALLS,
  HOUSE_WT,
  houseRoomAt,
  houseWalkable,
  type HouseFloor,
  type HouseWall,
  type Rect,
} from '@/config/houseInterior';
import { STATIONS } from '@/config/stations';
import type { SpeciesId } from '@/game/plants';
import { NavGrid } from './nav';

const T = 16;
const V = 1 / T;
/** The floor slabs are this thick, under each floor's standing height. */
const SLAB = 4 * V;

interface Wall {
  mesh: THREE.Object3D;
  /** A low stub left standing while an inside wall is cut away. */
  stub?: THREE.Object3D;
  def: HouseWall;
  /** Outward normal on the ground plane, and a point on the wall's line. */
  nx: number;
  nz: number;
  x: number;
  z: number;
}

/**
 * The spire house's rooms (config/houseInterior.ts): a cutaway, three-floor room set laid out like the
 * house outside. Only the floor the player is on, and those below it, are shown. Outside walls facing
 * the camera hide, like a dollhouse, and so do inside walls standing between the camera and the room
 * the player is in (leaving a low stub). Each floor has its own nav grid. Plants go in the spots in
 * HOUSE_SLOTS; empty ones show a saucer.
 */
export class HouseInterior {
  readonly group = new THREE.Group();
  /** Floor meshes for click-to-walk; `userData.floor` says which level. */
  readonly pickables: THREE.Mesh[] = [];
  readonly navs: [NavGrid, NavGrid, NavGrid];
  private readonly floors = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  private readonly walls: Wall[] = [];
  private readonly lamps: { light: THREE.PointLight; floor: HouseFloor; base: number; night: number; fire?: boolean }[] = [];
  private readonly wallMaterial = toonMaterial({}, {});
  private readonly slotPlants: THREE.Mesh[] = [];
  private readonly slotSaucers: THREE.Mesh[] = [];
  private readonly geoCache = new Map<string, THREE.BufferGeometry>();
  private decorKey = '';
  private shownFloor: HouseFloor = 0;

  constructor(private readonly material: THREE.Material) {
    this.group.name = 'houseInterior';
    this.group.visible = false;
    for (const g of this.floors) this.group.add(g);

    this.buildFloors();
    for (const w of HOUSE_WALLS) this.addWall(w);
    for (const p of HOUSE_PIERS)
      this.add(0, pier(Math.round((p.maxX - p.minX) * T), Math.round(HOUSE_WALL_H[0] * T), Math.round((p.maxZ - p.minZ) * T)), (p.minX + p.maxX) / 2, 0, (p.minZ + p.maxZ) / 2);
    this.buildStairs();
    this.furnish();

    // Plant spots: a saucer while empty, the plant once placed.
    HOUSE_SLOTS.forEach((s) => {
      const dish = new THREE.Mesh(this.geo('saucer', saucer), material);
      dish.receiveShadow = true;
      dish.position.set(s.x, s.y, s.z);
      this.floors[s.floor].add(dish);
      this.slotSaucers.push(dish);
      const plant = new THREE.Mesh(undefined, material);
      plant.castShadow = true;
      plant.visible = false;
      plant.position.set(s.x, s.y, s.z);
      this.floors[s.floor].add(plant);
      this.slotPlants.push(plant);
    });

    this.navs = [0, 1, 2].map(
      (f) => new NavGrid({ size: 20, heightAt: () => HOUSE_FLOOR_Y[f], walkable: (x, z) => houseWalkable(f as HouseFloor, x, z) }),
    ) as [NavGrid, NavGrid, NavGrid];
    this.setFloor(0);
  }

  // ---- Building the rooms ---------------------------------------------------------------------

  /** Flagstones in the stone storey's halls, planks in the library and upstairs; the floors above are open over the stairs. */
  private buildFloors() {
    const slab = (floor: HouseFloor, r: Rect, kind: 'stone' | 'plank') => {
      const w = Math.round((r.maxX - r.minX) * T);
      const d = Math.round((r.maxZ - r.minZ) * T);
      if (w <= 0 || d <= 0) return;
      const mesh = this.add(floor, kind === 'stone' ? flagstones(w, d) : plankFloor(w, d), (r.minX + r.maxX) / 2, HOUSE_FLOOR_Y[floor] - SLAB, (r.minZ + r.maxZ) / 2);
      mesh.castShadow = false;
      mesh.userData.floor = floor;
      this.pickables.push(mesh);
    };
    const r = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({ minX, maxX, minZ, maxZ });
    const room = (id: string) => HOUSE_ROOMS.find((x) => x.id === id)!.r;
    slab(0, room('gardenHall'), 'stone');
    slab(0, room('towerHall'), 'stone');
    slab(0, room('vestibule'), 'stone');
    slab(0, room('library'), 'plank');
    slab(1, room('plantLoft'), 'plank');
    slab(1, room('readingRoom'), 'plank');
    slab(1, { ...room('balcony'), minZ: 3 }, 'plank');
    // The landing, open over the stair up from the hall.
    const [a, b] = HOUSE_STAIRS;
    slab(1, r(-2, 2, -3, a.topZ), 'plank');
    slab(1, r(a.x1, 2, a.topZ, 1), 'plank');
    // The gallery, open over the stair up from the landing.
    slab(2, r(-2.4, 2.4, -3.4, b.topZ), 'plank');
    slab(2, r(-2.4, 2.4, b.bottomZ, 1.4), 'plank');
    slab(2, r(-2.4, b.x0, b.topZ, b.bottomZ), 'plank');
    slab(2, r(b.x1, 2.4, b.topZ, b.bottomZ), 'plank');
    // Railings round the stairwells, and round the balcony.
    this.add(1, railing(Math.round((1 - a.topZ) * T)), a.x1 + V, HOUSE_FLOOR_Y[1], (a.topZ + 1) / 2, Math.PI / 2);
    this.add(2, railing(Math.round((b.bottomZ - b.topZ) * T)), b.x0 - V, HOUSE_FLOOR_Y[2], (b.topZ + b.bottomZ) / 2, Math.PI / 2);
    this.add(2, railing(Math.round((b.x1 - b.x0) * T)), (b.x0 + b.x1) / 2, HOUSE_FLOOR_Y[2], b.bottomZ + V);
    const bal = room('balcony');
    this.add(1, railing(Math.round((bal.maxX - bal.minX) * T)), (bal.minX + bal.maxX) / 2, HOUSE_FLOOR_Y[1], bal.maxZ);
    for (const x of [bal.minX, bal.maxX]) this.add(1, railing(Math.round((bal.maxZ - 3) * T)), x, HOUSE_FLOOR_Y[1], (bal.maxZ + 3) / 2, Math.PI / 2);
  }

  private addWall(def: HouseWall) {
    const f = def.floor;
    const len = Math.round((def.to - def.from) * T);
    const h = Math.round(HOUSE_WALL_H[f] * T);
    // Turn the wall so its inner face looks into the room (away from `out`); its own x then runs
    // along the axis one way or the other.
    const n: [number, number] = def.axis === 'x' ? [0, def.out] : [def.out, 0];
    const rotY = def.axis === 'x' ? (def.out < 0 ? 0 : Math.PI) : def.out < 0 ? Math.PI / 2 : -Math.PI / 2;
    const forward = def.axis === 'x' ? def.out < 0 : def.out > 0;
    const openings: HouseOpening[] = def.openings.map((o) => {
      const along = forward ? o.c - def.from : def.to - o.c;
      const c = Math.round(along * T);
      const w = Math.round(o.w * T);
      const bottom = o.door ? Math.round(SLAB * T) : Math.round((o.bottom + SLAB) * T);
      return { from: c - Math.floor(w / 2), to: c + Math.ceil(w / 2) - 1, bottom, top: bottom + Math.round(o.h * T), door: o.door, arch: o.arch };
    });
    const model = (height: number) => (def.style === 'stone' ? stoneWall : timberWall)(len, height, openings);
    const off = def.inner ? 0 : (def.out * HOUSE_WT) / 2;
    const mid = (def.from + def.to) / 2;
    const x = def.axis === 'x' ? mid : def.at + off;
    const z = def.axis === 'x' ? def.at + off : mid;
    const y = HOUSE_FLOOR_Y[f] - SLAB;
    const mesh = this.add(f, model(h), x, y, z, rotY);
    // Only the panes take the season; nothing else indoors gets snow or rain.
    mesh.geometry.dispose();
    mesh.geometry = meshModel(model(h), undefined, (c) => (GLASS_COLORS.includes(c) ? Surf.Glass : -1));
    mesh.material = this.wallMaterial;
    mesh.castShadow = false;
    const wall: Wall = { mesh, def, nx: n[0], nz: n[1], x, z };
    if (def.inner) {
      wall.stub = this.add(f, model(Math.round(SLAB * T) + 22), x, y, z, rotY);
      wall.stub.castShadow = false;
      wall.stub.visible = false;
    }
    this.walls.push(wall);
  }

  private buildStairs() {
    for (const s of HOUSE_STAIRS) {
      const w = Math.round((s.x1 - s.x0) * T);
      const d = Math.round((s.bottomZ - s.topZ) * T);
      const rise = Math.round((HOUSE_FLOOR_Y[s.from + 1] - HOUSE_FLOOR_Y[s.from]) * T);
      this.add(s.from, stairs(w, d, rise, s.steps), (s.x0 + s.x1) / 2, HOUSE_FLOOR_Y[s.from], (s.bottomZ + s.topZ) / 2);
    }
  }

  private furnish() {
    const g = HOUSE_FLOOR_Y[0];
    const l = HOUSE_FLOOR_Y[1];
    const t = HOUSE_FLOOR_Y[2];

    // Garden hall: a long bench under the back windows, a stepped stand on the left wall, a round table on a rug.
    this.add(0, rug(56, 40, 0x6b7f4a, 0xb5653a), -5.0, g, 0.4);
    this.add(0, plantBench(Math.round(F.hallBench.length * T)), F.hallBench.x, g, F.hallBench.z);
    this.add(0, plantStand(Math.round(HOUSE_STAND.low * T), Math.round(HOUSE_STAND.high * T)), F.hallStand.x, g, F.hallStand.z, Math.PI / 2);
    this.add(0, smallTable(Math.round(F.hallTable.top * T)), F.hallTable.x, g, F.hallTable.z);
    this.lamp(0, -5.0, g + 2.4, 0.2, 0xffc47a, 0.45, 3);

    // Tower hall: a rug at the foot of the stair, a side table by the library doorway.
    this.add(0, rug(30, 30, 0x7a4a5e, 0xd2c4a0), 0.2, g, -1.0);
    this.add(0, smallTable(Math.round(F.towerTable.top * T)), F.towerTable.x, g, F.towerTable.z);
    this.lamp(0, 0, g + 2.4, -1.0, 0xffc47a, 0.35, 2.5);
    // Vestibule: a lamp inside the door.
    this.lamp(0, 0, g + 2.2, 2.6, 0xffb060, 0.3, 2.5);

    // Library: the fireplace under the chimney, a sofa facing it across a coffee table, shelves of books.
    this.add(0, rug(60, 40, 0x3a5029, 0xc49a3a), F.coffee.x, g, -1.0);
    this.add(0, fireplace(Math.round(HOUSE_WALL_H[0] * T)), F.fire.x, g, F.fire.z, -Math.PI / 2);
    this.add(0, sofa(), F.sofa.x, g, F.sofa.z, Math.PI);
    this.add(0, coffeeTable(), F.coffee.x, g, F.coffee.z);
    for (const s of F.shelves) this.add(0, bookshelf(), s.x, g, s.z, -Math.PI / 2);
    this.add(0, lowBookshelf(Math.round(F.lowShelf.length * T)), F.lowShelf.x, g, F.lowShelf.z, Math.PI);
    this.add(0, smallTable(Math.round(F.sideTable.top * T)), F.sideTable.x, g, F.sideTable.z);
    this.add(0, armchair(), F.armchair.x, g, F.armchair.z, Math.atan2(F.fire.x - F.armchair.x, F.fire.z - F.armchair.z));
    this.add(0, tableLamp(), F.sideTable.x, g + F.sideTable.top, F.sideTable.z + 0.2);
    this.lamp(0, F.fire.x, g + 0.6, F.fire.z + 0.7, 0xff8a3a, 1.4, 5, true);
    this.lamp(0, F.sideTable.x, g + 1.0, F.sideTable.z + 0.4, 0xffb060, 0.3, 3);

    // Plant loft: tiered benches on the back and left walls, a reading chair by the front windows.
    this.add(1, rug(48, 36, 0x7a6a3a, 0xd2c4a0), -5.0, l, 0.6);
    this.add(1, plantBench(Math.round(F.loftBack.length * T)), F.loftBack.x, l, F.loftBack.z);
    this.add(1, plantBench(Math.round(F.loftLeft.length * T)), F.loftLeft.x, l, F.loftLeft.z, Math.PI / 2);
    this.add(1, armchair(), F.loftChair.x, l, F.loftChair.z, Math.PI * 0.8);
    this.lamp(1, -5.0, l + 2.3, 0, 0xffc47a, 0.4, 3);
    // Tower landing.
    this.lamp(1, 0, l + 2.2, -1.2, 0xffc47a, 0.3, 2.5);

    // Reading room: a desk under the back window, a tall bookshelf and a sideboard on the right wall,
    // two armchairs round a little table.
    this.add(1, rug(44, 36, 0x405d86, 0xd2c4a0), 4.2, l, 0.2);
    this.add(1, table(Math.round(1.5 * T)), F.desk.x, l, F.desk.z);
    this.add(1, chair(), F.desk.x - 0.3, l, F.desk.z + 0.7, Math.PI);
    this.add(1, wallShelf(40), F.desk.x - 1.6, l + 1.9, -3 + 5 / 32);
    this.add(1, bookshelf(), F.readShelf.x, l, F.readShelf.z, -Math.PI / 2);
    this.add(1, sideboard(Math.round(F.readBoard.width * T)), F.readBoard.x, l, F.readBoard.z, -Math.PI / 2);
    for (const c of F.readChairs) this.add(1, armchair(), c.x, l, c.z, c.face);
    this.add(1, smallTable(Math.round(F.readTable.top * T)), F.readTable.x, l, F.readTable.z);
    this.add(1, tableLamp(), F.desk.x - 0.5, l + 12 / 16, F.desk.z);
    this.lamp(1, F.desk.x - 0.5, l + 1.1, F.desk.z + 0.4, 0xffb060, 0.3, 3);
    this.lamp(1, 4.6, l + 2.3, 0.4, 0xffc47a, 0.35, 3);

    // Tower gallery: a round table and a chair to sit and look out from.
    this.add(2, rug(36, 30, 0x5e3524, 0xd9b35a), -0.6, t, -1.0);
    this.add(2, smallTable(Math.round(F.galleryTable.top * T)), F.galleryTable.x, t, F.galleryTable.z);
    this.add(2, armchair(), F.galleryChair.x, t, F.galleryChair.z, Math.PI * 0.75);
    this.lamp(2, 0, t + 2.0, -1.0, 0xffc47a, 0.35, 3);
  }

  private geo(key: string, factory: () => VoxelModel) {
    let geo = this.geoCache.get(key);
    if (!geo) {
      geo = meshModel(factory());
      this.geoCache.set(key, geo);
    }
    return geo;
  }

  private add(floor: HouseFloor, model: VoxelModel, x: number, y: number, z: number, rotY = 0) {
    const mesh = new THREE.Mesh(meshModel(model), this.material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.floors[floor].add(mesh);
    return mesh;
  }

  private lamp(floor: HouseFloor, x: number, y: number, z: number, color: number, base: number, night: number, fire = false) {
    const light = new THREE.PointLight(color, base, 6, 1.6);
    light.position.set(x, y, z);
    // Every lamp stays in the scene (dark while its floor is hidden), so changing floors doesn't
    // change the number of lights and recompile the materials.
    this.group.add(light);
    this.lamps.push({ light, floor, base, night, fire });
  }

  // ---- Every frame and from the game state ------------------------------------------------------

  /** Shows the floor the player is on and those below it; hides the ones above. */
  setFloor(floor: HouseFloor) {
    this.shownFloor = floor;
    this.floors.forEach((g, i) => (g.visible = i <= floor));
  }

  /**
   * Hides outside walls facing the camera, and inside walls between the camera and the player (at
   * px, pz); lamps glow brighter at night, and the fire burns higher when it's cold (`cozy`).
   */
  update(yaw: number, nightFactor: number, cozy: number, px: number, pz: number) {
    const cx = Math.sin(yaw);
    const cz = Math.cos(yaw);
    for (const w of this.walls) {
      const facing = w.nx * cx + w.nz * cz;
      let hide: boolean;
      if (w.def.inner) {
        const side = (px - w.x) * w.nx + (pz - w.z) * w.nz;
        hide = Math.abs(facing) >= 0.2 && Math.sign(side) !== Math.sign(facing);
      } else hide = facing >= 0.2;
      w.mesh.visible = !hide;
      if (w.stub) w.stub.visible = hide;
    }
    for (const l of this.lamps)
      l.light.intensity = l.floor <= this.shownFloor ? l.base * (l.fire ? 1 + cozy * 0.8 : 1) + l.night * nightFactor : 0;
  }

  /** Where the camera looks: the middle of the room the player is in. */
  focusPoint(floor: HouseFloor, x: number, z: number) {
    const r = houseRoomAt(floor, x, z);
    if (!r) return { x, z };
    // The balcony and the vestibule are small: keep the room beside them in view.
    if (r.id === 'balcony') return { x: 5, z: 1.2 };
    if (r.id === 'vestibule') return { x: 0, z: 0.6 };
    return { x: (r.r.minX + r.r.maxX) / 2, z: (r.r.minZ + r.r.maxZ) / 2 };
  }

  /** Plants placed in the house; empty spots show a saucer. */
  setDecor(decor: (SpeciesId | null)[]) {
    const key = decor.join(',');
    if (key === this.decorKey) return;
    this.decorKey = key;
    HOUSE_SLOTS.forEach((s, i) => {
      const sp = decor[i] ?? null;
      const mesh = this.slotPlants[i];
      mesh.visible = !!sp;
      this.slotSaucers[i].visible = !sp;
      if (!sp) return;
      // Plants on furniture sit in plain pots; floor spots can have a stand. Offset the spot number
      // so the house's pots don't simply repeat the cabin's.
      const onFurniture = s.y > HOUSE_FLOOR_Y[s.floor] + 0.01;
      const style = potStyleFor(i + 7, onFurniture);
      const look = plantVariant(i + 101, sp);
      mesh.geometry = this.geo(`plant:${sp}:${style}:${look}`, () => pottedPlant(sp, 3, style, look));
    });
  }

  /** Marker position for a station in the house (the door, the stairs, the plant spots). */
  markerPoint(id: string, out: THREE.Vector3) {
    const def = STATIONS.find((s) => s.id === id);
    if (!def || def.area !== 'house') return null;
    const slot = def.slot !== undefined ? HOUSE_SLOTS[def.slot] : undefined;
    const floor = (def.floor ?? 0) as HouseFloor;
    if (def.kind === 'houseExit') return out.set(def.x, HOUSE_FLOOR_Y[0] + 2.75, def.z);
    if (slot) return out.set(slot.x, slot.y + 0.9, slot.z);
    return out.set(def.x, HOUSE_FLOOR_Y[floor] + 1.6, def.z);
  }
}
