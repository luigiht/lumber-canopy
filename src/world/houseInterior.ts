import * as THREE from 'three';
import { meshModel } from '@/voxel/greedyMesh';
import type { VoxelModel } from '@/voxel/VoxelModel';
import {
  armchair,
  bookshelf,
  chair,
  coffeeTable,
  fireplace,
  floorLamp,
  FLOOR_LAMP_SHADE,
  gardenLamp,
  GARDEN_LAMP_HEAD,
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
import { emptyRailPlanter, plantVariant, pottedPlant, potStyleFor } from '@/voxel/models/stations';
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
/**
 * Snaps a length in tiles to whole voxels. Every edge is placed this way, so pieces that meet at the
 * same line meet exactly: overlapping by a fraction of a voxel, their faces would flicker (z-fight).
 */
const vox = (v: number) => Math.round(v * T);
/** A box's size in voxels and its centre in tiles, from its edges in tiles. */
const span = (from: number, to: number) => ({ n: vox(to) - vox(from), mid: (vox(from) + vox(to)) / 2 / T });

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
    for (const p of HOUSE_PIERS) {
      const [x, z] = [span(p.minX, p.maxX), span(p.minZ, p.maxZ)];
      this.add(0, pier(x.n, vox(HOUSE_WALL_H[0]), z.n), x.mid, 0, z.mid);
    }
    this.buildStairs();
    this.furnish();

    // Plant spots: a saucer (or an empty planter on a railing) while empty, the plant once placed.
    HOUSE_SLOTS.forEach((s) => {
      const hanging = s.hang !== undefined;
      const dish = new THREE.Mesh(hanging ? this.geo('railPlanter', emptyRailPlanter) : this.geo('saucer', saucer), material);
      dish.receiveShadow = true;
      dish.position.set(s.x, s.y, s.z);
      dish.rotation.y = s.hang ?? 0;
      this.floors[s.floor].add(dish);
      this.slotSaucers.push(dish);
      const plant = new THREE.Mesh(undefined, material);
      plant.castShadow = true;
      plant.visible = false;
      plant.position.set(s.x, s.y, s.z);
      plant.rotation.y = s.hang ?? 0;
      this.floors[s.floor].add(plant);
      this.slotPlants.push(plant);
    });

    this.navs = [0, 1, 2].map(
      (f) => new NavGrid({ size: 20, heightAt: () => HOUSE_FLOOR_Y[f], walkable: (x, z) => houseWalkable(f as HouseFloor, x, z) }),
    ) as [NavGrid, NavGrid, NavGrid];
    this.setFloor(0);
  }

  // ---- Building the rooms ---------------------------------------------------------------------

  /**
   * Flagstones in the stone storey's halls, planks in the library and upstairs; the floors above are
   * open over the stairs. Each slab stops at the faces of the inside walls along its edges rather
   * than running under them, so a doorway's sill meets the floor instead of lying in it.
   */
  private buildFloors() {
    const inner = HOUSE_WALLS.filter((w) => w.inner);
    const slab = (floor: HouseFloor, r: Rect, kind: 'stone' | 'plank') => {
      // Split at the ends of inside walls along the slab's x edges (they all run along z), then
      // pull each piece's edge back to the wall's face where the wall covers it.
      const walls = inner.filter((w) => w.floor === floor && w.axis === 'z' && (w.at === r.minX || w.at === r.maxX));
      const cuts = [r.minZ, r.maxZ, ...walls.flatMap((w) => [w.from, w.to]).filter((z) => z > r.minZ && z < r.maxZ)].sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const [z0, z1] = [cuts[i], cuts[i + 1]];
        const covers = (at: number) => walls.some((w) => w.at === at && w.from <= z0 && w.to >= z1);
        const minX = r.minX + (covers(r.minX) ? HOUSE_WT / 2 : 0);
        const maxX = r.maxX - (covers(r.maxX) ? HOUSE_WT / 2 : 0);
        const [x, z] = [span(minX, maxX), span(z0, z1)];
        if (x.n <= 0 || z.n <= 0) continue;
        const mesh = this.add(floor, kind === 'stone' ? flagstones(x.n, z.n) : plankFloor(x.n, z.n), x.mid, HOUSE_FLOOR_Y[floor] - SLAB, z.mid);
        mesh.castShadow = false;
        mesh.userData.floor = floor;
        this.pickables.push(mesh);
      }
    };
    const r = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({ minX, maxX, minZ, maxZ });
    const room = (id: string) => HOUSE_ROOMS.find((x) => x.id === id)!.r;
    slab(0, room('gardenHall'), 'stone');
    slab(0, room('towerHall'), 'stone');
    slab(0, room('vestibule'), 'stone');
    slab(0, room('library'), 'plank');
    slab(1, room('plantLoft'), 'plank');
    slab(1, room('readingRoom'), 'plank');
    // The balcony starts at the wall's outer face, clear of the door's sill.
    slab(1, room('balcony'), 'plank');
    // The landing, open over the stair up from the hall.
    const [a, b] = HOUSE_STAIRS;
    slab(1, r(-2, 2, -3, a.topZ), 'plank');
    slab(1, r(a.x1, 2, a.topZ, 1), 'plank');
    slab(1, r(-2, a.x0, a.topZ, 1), 'plank');
    // The gallery, open over the stair up from the landing.
    slab(2, r(-2.4, 2.4, -3.4, b.topZ), 'plank');
    slab(2, r(-2.4, 2.4, b.bottomZ, 1.4), 'plank');
    slab(2, r(-2.4, b.x0, b.topZ, b.bottomZ), 'plank');
    slab(2, r(b.x1, 2.4, b.topZ, b.bottomZ), 'plank');
    // Railings (two voxels deep) on the floor's edge round the stairwells and the balcony. Where two
    // meet, one runs through the corner and the other stops against it.
    const rail = (floor: HouseFloor, along: 'x' | 'z', at: number, from: number, to: number) => {
      const s = span(from, to);
      this.add(floor, railing(s.n), along === 'x' ? s.mid : vox(at) / T, HOUSE_FLOOR_Y[floor], along === 'x' ? vox(at) / T : s.mid, along === 'x' ? 0 : Math.PI / 2);
    };
    rail(1, 'z', a.x1 + V, a.topZ, 1);
    rail(2, 'x', b.bottomZ + V, b.x0 - 2 * V, b.x1);
    rail(2, 'z', b.x0 - V, b.topZ, b.bottomZ);
    const bal = room('balcony');
    rail(1, 'x', bal.maxZ - V, bal.minX, bal.maxX);
    rail(1, 'z', bal.minX + V, bal.minZ, bal.maxZ - 2 * V);
    rail(1, 'z', bal.maxX - V, bal.minZ, bal.maxZ - 2 * V);
  }

  private addWall(def: HouseWall) {
    const f = def.floor;
    const run = span(def.from, def.to);
    const len = run.n;
    const h = vox(HOUSE_WALL_H[f]);
    // Turn the wall so its inner face looks into the room (away from `out`); its own x then runs
    // along the axis one way or the other.
    const n: [number, number] = def.axis === 'x' ? [0, def.out] : [def.out, 0];
    const rotY = def.axis === 'x' ? (def.out < 0 ? 0 : Math.PI) : def.out < 0 ? Math.PI / 2 : -Math.PI / 2;
    const forward = def.axis === 'x' ? def.out < 0 : def.out > 0;
    const openings: HouseOpening[] = def.openings.map((o) => {
      const c = forward ? vox(o.c) - vox(def.from) : vox(def.to) - vox(o.c);
      const w = Math.round(o.w * T);
      const bottom = o.door ? Math.round(SLAB * T) : Math.round((o.bottom + SLAB) * T);
      return { from: c - Math.floor(w / 2), to: c + Math.ceil(w / 2) - 1, bottom, top: bottom + Math.round(o.h * T), door: o.door, arch: o.arch };
    });
    const model = (height: number) => (def.style === 'stone' ? stoneWall : timberWall)(len, height, openings);
    const off = def.inner ? 0 : (def.out * HOUSE_WT) / 2;
    const across = vox(def.at + off) / T;
    const x = def.axis === 'x' ? run.mid : across;
    const z = def.axis === 'x' ? across : run.mid;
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
      const [x, z] = [span(s.x0, s.x1), span(s.topZ, s.bottomZ)];
      const rise = vox(HOUSE_FLOOR_Y[s.from + 1] - HOUSE_FLOOR_Y[s.from]);
      this.add(s.from, stairs(x.n, z.n, rise, s.steps), x.mid, HOUSE_FLOOR_Y[s.from], z.mid);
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
    // A garden lantern in the front corner. Its light sits a little out from the head, toward the
    // room: inside or right against it, it would burn the panes out.
    this.add(0, gardenLamp(), F.hallLamp.x, g, F.hallLamp.z);
    this.lamp(0, F.hallLamp.x + 0.4, g + (GARDEN_LAMP_HEAD + 2) * V, F.hallLamp.z - 0.4, 0xffb060, 0.2, 1.2);
    this.lamp(0, -5.0, g + 2.4, 0.2, 0xffc47a, 0.45, 3);

    // Tower hall: a rug at the foot of the stair, a side table by the library doorway, a standing
    // lamp in the back corner (its light just under the shade).
    this.add(0, rug(30, 30, 0x7a4a5e, 0xd2c4a0), 0.2, g, -1.0);
    this.add(0, smallTable(Math.round(F.towerTable.top * T)), F.towerTable.x, g, F.towerTable.z);
    this.add(0, floorLamp(), F.towerLamp.x, g, F.towerLamp.z);
    this.lamp(0, F.towerLamp.x, g + FLOOR_LAMP_SHADE * V - 0.15, F.towerLamp.z + 0.15, 0xffb060, 0.3, 1.8);
    this.lamp(0, 0, g + 2.4, -1.0, 0xffc47a, 0.35, 2.5);
    // Vestibule: a lamp inside the door.
    this.lamp(0, 0, g + 2.2, 2.6, 0xffb060, 0.3, 2.5);

    // Library: the fireplace under the chimney, a sofa facing it across a coffee table, shelves of books.
    this.add(0, rug(60, 40, 0x3a5029, 0xc49a3a), F.coffee.x, g, -1.0);
    // Up to the underside of the floor above, not through it.
    this.add(0, fireplace(vox(HOUSE_FLOOR_Y[1] - SLAB - g)), F.fire.x, g, F.fire.z, -Math.PI / 2);
    this.add(0, sofa(), F.sofa.x, g, F.sofa.z, Math.PI);
    this.add(0, coffeeTable(), F.coffee.x, g, F.coffee.z);
    for (const s of F.shelves) this.add(0, bookshelf(), s.x, g, s.z, -Math.PI / 2);
    this.add(0, lowBookshelf(Math.round(F.lowShelf.length * T)), F.lowShelf.x, g, F.lowShelf.z, Math.PI);
    this.add(0, smallTable(Math.round(F.sideTable.top * T)), F.sideTable.x, g, F.sideTable.z);
    this.add(0, armchair(), F.armchair.x, g, F.armchair.z, Math.atan2(F.fire.x - F.armchair.x, F.fire.z - F.armchair.z));
    // The reading lamp on the coffee table, beside the book; the side table is left for a plant.
    this.add(0, tableLamp(), F.coffee.x - 0.3, g + 7 / 16, F.coffee.z);
    // The fire's glow, at the mouth of the firebox. Softer than the cabin's: the coffee table stands
    // right at the hearth, and a stronger or nearer light washes it out at night.
    this.lamp(0, F.fire.x, g + 0.9, F.fire.z + 0.55, 0xff8a3a, 1.0, 2.2, true);
    // The reading lamp's light sits above its shade: inside it, or close over the table, it burns them out.
    this.lamp(0, F.coffee.x - 0.3, g + 7 / 16 + 9 / 16 + 0.35, F.coffee.z, 0xffb060, 0.15, 0.7);

    // Plant loft: tiered benches on the back and left walls, a reading chair by the front windows facing the rug.
    const loftRug = { x: -5.0, z: 0.6 };
    this.add(1, rug(48, 36, 0x7a6a3a, 0xd2c4a0), loftRug.x, l, loftRug.z);
    this.add(1, plantBench(Math.round(F.loftBack.length * T)), F.loftBack.x, l, F.loftBack.z);
    this.add(1, plantBench(Math.round(F.loftLeft.length * T)), F.loftLeft.x, l, F.loftLeft.z, Math.PI / 2);
    // The chair faces the middle of the rug.
    this.add(1, armchair(), F.loftChair.x, l, F.loftChair.z, Math.atan2(loftRug.x - F.loftChair.x, loftRug.z - F.loftChair.z));
    this.lamp(1, -5.0, l + 2.3, 0, 0xffc47a, 0.4, 3);
    // Tower landing.
    this.lamp(1, 0, l + 2.2, -1.2, 0xffc47a, 0.3, 2.5);

    // Reading room: a desk under the back window, a tall bookshelf and a sideboard on the right wall,
    // two armchairs side by side on the rug, facing a little table.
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
      const style = s.hang !== undefined ? 'planter' : potStyleFor(i + 7, onFurniture);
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
