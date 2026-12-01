import * as THREE from 'three';
import { meshModel } from '@/voxel/greedyMesh';
import type { VoxelModel } from '@/voxel/VoxelModel';
import {
  armchair,
  bed,
  bookshelf,
  chair,
  coffeeTable,
  counter,
  fireplace,
  groundFloor,
  loftFloor,
  nightstand,
  railing,
  rug,
  saucer,
  sideboard,
  sideTable,
  sofa,
  stairs,
  table,
  tableLamp,
  wall,
  wallShelf,
  wardrobe,
  lowBookshelf,
  recordPlayer,
  curioCabinet,
  floatingShelf,
  plantStand,
  kitchenRack,
  loungeChair,
  ottoman,
  smallTable,
  FLOATING_SHELF_H,
  GLASS_COLORS,
} from '@/voxel/models/interior';
import { toonMaterial } from '@/engine/toon';
import { Surf } from '@/voxel/surfaces';
import { plantVariant, pottedPlant, potStyleFor } from '@/voxel/models/stations';
import { ARMCHAIR, BOOKCASE, INTERIOR, KITCHEN_RACK, LOUNGE, PLANT_STAND, SIDE_TABLE, interiorWalkable, type Floor } from '@/config/interior';
import { DECOR_SLOTS, STATIONS } from '@/config/stations';
import type { SpeciesId } from '@/game/plants';
import { NavGrid } from './nav';

const T = 16;
const V = 1 / T;
const { minX, maxX, minZ, maxZ, wallThickness: WT, wallHeight, floorY, loftEdgeZ, kitchenX, stairs: ST, door } = INTERIOR;
/** The living-room rug: forest green with a gold pattern. */
const C_RUG = { main: 0x3a5029, border: 0xc49a3a };

/** Marker heights above each inside station's floor. */
const MARKER_LIFT = 1.0;
/** Where the curio cabinet stands along the loft's right-hand wall (between the wardrobe and the stairs). */
const KEEPSAKE_Z = -2.3;

interface Wall {
  mesh: THREE.Object3D;
  /** Outward normal on the ground plane. */
  nx: number;
  nz: number;
}

/**
 * The cabin interior: a cutaway two-floor room set (living room and kitchen downstairs, bedroom in
 * the loft) with furniture, warm lamps and plant spots. The walls between the camera and the room
 * hide automatically, like a dollhouse. Each floor has its own nav grid.
 */
export class Interior {
  readonly group = new THREE.Group();
  /** Floor meshes for click-to-walk; `userData.floor` says which level. */
  readonly pickables: THREE.Mesh[] = [];
  readonly navs: [NavGrid, NavGrid];
  private readonly walls: Wall[] = [];
  private readonly lamps: { light: THREE.PointLight; base: number; night: number }[] = [];
  private fire: { light: THREE.PointLight; base: number; night: number } | null = null;
  /** Walls use their own material: their window panes frost over and catch raindrops. */
  private readonly wallMaterial = toonMaterial({}, {});
  private readonly slotPlants = new Map<number, THREE.Mesh>();
  private readonly slotSaucers = new Map<number, THREE.Mesh>();
  private readonly geoCache = new Map<string, THREE.BufferGeometry>();
  private decorKey = '';
  private readonly keepsake: THREE.Object3D;

  constructor(private readonly material: THREE.Material) {
    this.group.name = 'interior';
    this.group.visible = false;

    // Floors.
    const W = Math.round((maxX - minX) * T);
    const D = Math.round((maxZ - minZ) * T);
    const ground = this.add(groundFloor(W, D, Math.round((kitchenX - minX) * T)), 0, 0, 0);
    ground.userData.floor = 0;
    this.pickables.push(ground as THREE.Mesh);
    // The stairs' top step meets the loft edge, so the loft floor needs no opening.
    const loft = this.add(loftFloor(W, Math.round((loftEdgeZ - minZ) * T)), 0, floorY[1] - 4 * V, (minZ + loftEdgeZ) / 2);
    loft.userData.floor = 1;
    this.pickables.push(loft as THREE.Mesh);
    const railLen = Math.round((ST.x0 - minX) * T);
    this.add(railing(railLen), minX + railLen / T / 2, floorY[1], loftEdgeZ - V);
    const sw = Math.round((ST.x1 - ST.x0) * T);
    const sd = Math.round((ST.z1 - ST.z0) * T);
    this.add(stairs(sw, sd, Math.round((floorY[1] - floorY[0]) * T), ST.steps), (ST.x0 + ST.x1) / 2, floorY[0], (ST.z0 + ST.z1) / 2);

    // Walls: back (-z, a tall gable end under the roof peak), front (+z), left (-x), right (+x),
    // with windows and the front door.
    const h = Math.round(wallHeight * T);
    const lenX = Math.round((maxX - minX + 2 * WT) * T);
    const lenZ = Math.round((maxZ - minZ) * T);
    // `centre` is where the opening should land in the room. A wall turned half round (the front) or a
    // quarter turn to the left wall runs backwards along its axis, so its openings are mirrored first.
    const win = (centre: number, from: number, bottom: number, width = 18, height = 18, mirrored = false) => {
      const c = Math.round(((mirrored ? -centre : centre) - from) * T);
      return { from: c - width / 2, to: c + width / 2, bottom: Math.round(bottom * T), top: Math.round(bottom * T) + height };
    };
    const xFrom = minX - WT;
    this.addWall(
      wall(
        lenX,
        h,
        [win(-2.4, xFrom, 1.3), win(3.2, xFrom, 1.9, 18, 12), win(-2.4, xFrom, 4.3), win(2.4, xFrom, 4.3), win(0, xFrom, 6.9, 22, 20)],
        Math.round(INTERIOR.gableHeight * T),
      ),
      0,
      minZ - WT / 2,
      0,
      0,
      -1,
    );
    this.addWall(
      wall(lenX, h, [
        { ...win(door.x0 / 2 + door.x1 / 2, xFrom, floorY[0], Math.round((door.x1 - door.x0) * T), Math.round(door.height * T), true), door: true },
        win(-1.8, xFrom, 1.3, 18, 18, true),
        win(3.6, xFrom, 1.3, 14, 18, true),
      ]),
      0,
      maxZ + WT / 2,
      Math.PI,
      0,
      1,
    );
    // Side walls run along z; rotate a wall built along x by a quarter turn.
    const zFrom = minZ;
    // Both windows sit above a low bookshelf: the bookcase by the fireplace downstairs, and the one in the loft.
    this.addWall(wall(lenZ, h, [win(BOOKCASE.z, zFrom, 1.6, 18, 18, true), win(-2.6, zFrom, 4.7, 18, 14, true)]), minX - WT / 2, 0, Math.PI / 2, -1, 0);
    this.addWall(wall(lenZ, h, [win(-2.2, zFrom, 1.3), win(-2.0, zFrom, 4.3), win(1.6, zFrom, 1.3, 14)]), maxX + WT / 2, 0, -Math.PI / 2, 1, 0);

    // Living room: sofa against the back wall, a stone fireplace on the left wall, a reading corner.
    const g = floorY[0];
    this.add(rug(60, 40, C_RUG.main, C_RUG.border), -2.4, g, -1.2);
    this.add(sofa(), -2.5, g, minZ + 15 / 32);
    this.add(coffeeTable(), -2.5, g, -1.47);
    this.add(fireplace(Math.round(wallHeight * T)), minX + 8 / 16, g, 0.7);
    this.add(armchair(), ARMCHAIR.x, g, ARMCHAIR.z, ARMCHAIR.facing); // turned to the coffee table's corner
    this.add(bookshelf(), -0.35, g, minZ + 7 / 32);
    this.add(sideTable(), SIDE_TABLE.x, g, SIDE_TABLE.z);
    // A low bookcase between the fireplace and the front corner, two plant spots on top.
    this.add(lowBookshelf(32), minX + 7 / 32, g, BOOKCASE.z, Math.PI / 2);
    // A lounge chair and ottoman inside the front door, facing the fire, with a small table on the
    // chair's right.
    this.add(loungeChair(), LOUNGE.chair.x, g, LOUNGE.chair.z, LOUNGE.facing);
    this.add(ottoman(), LOUNGE.ottoman.x, g, LOUNGE.ottoman.z, LOUNGE.facing);
    this.add(smallTable(Math.round(LOUNGE.table.top * T)), LOUNGE.table.x, g, LOUNGE.table.z);
    this.lamp(SIDE_TABLE.x, g + 0.9, SIDE_TABLE.z, 0xffb060, 0.3, 2);
    this.lamp(minX + 1.2, g + 0.6, 0.7, 0xff8a3a, 1.4, 5); // the fire's glow
    // A stepped plant stand on the left wall, the low step toward the front.
    this.add(plantStand(Math.round(PLANT_STAND.low * T), Math.round(PLANT_STAND.high * T)), minX + 9 / 32, g, PLANT_STAND.z, Math.PI / 2);
    this.fire = this.lamps[this.lamps.length - 1];

    // Kitchen.
    const cw = Math.round((4.95 - 1.45) * T);
    this.add(counter(cw), 1.45 + cw / T / 2, g, minZ + 10 / 32);
    this.add(wallShelf(48), 3.2, g + 2.05, minZ + 5 / 32);
    this.add(table(), 2.3, g, 0.85);
    this.add(chair(), 2.3, g, 0.05);
    this.add(chair(), 2.3, g, 1.65, Math.PI);
    // An open shelving rack against the right wall, between the counter and the stairs.
    this.add(kitchenRack(Math.round(KITCHEN_RACK.top * T)), maxX - 8 / 32, g, KITCHEN_RACK.z, -Math.PI / 2);
    this.lamp(2.8, g + 2.4, -1.4, 0xffc47a, 0.5, 4);

    // Bedroom loft.
    const l = floorY[1];
    const nsZ = minZ + 10 / 32;
    this.add(rug(40, 24, 0x405d86, 0xd2c4a0), 0.9, l, -2.2);
    this.add(bed(), -2.2, l, minZ + 34 / 32);
    // A bedside table with a lamp on each side of the bed.
    for (const nx of [-3.65, -0.7]) {
      this.add(nightstand(), nx, l, nsZ);
      this.add(tableLamp(), nx, l + 10 / 16, nsZ);
      this.lamp(nx, l + 1.0, nsZ + 0.3, 0xffb060, 0.3, 3);
    }
    // A sideboard under the back window (it holds a plant spot); the tall wardrobe stands in the
    // corner, clear of the windows.
    this.add(sideboard(24), 2.4, l, minZ + 9 / 32);
    this.add(wardrobe(), maxX - 13 / 16, l, minZ + 9 / 32);
    this.add(armchair(), 0.75, l, -1.15, Math.PI);
    this.lamp(0.2, l + 2.2, -2.0, 0xffc47a, 0.3, 3);
    // Low bookshelf along the left wall, across the bed from the bedside table, with a record player on top.
    const shelfX = minX + 7 / 32;
    this.add(lowBookshelf(32), shelfX, l, -2.95, Math.PI / 2);
    this.add(recordPlayer(), shelfX, l + 18 / 16, -2.95, Math.PI / 2);
    // The naturalist's curio cabinet, under the right-hand window: hidden until the journal is complete.
    this.keepsake = this.add(curioCabinet(), maxX - 7 / 32, l, KEEPSAKE_Z, -Math.PI / 2);
    this.keepsake.visible = false;

    // Plant spots: a saucer while empty, the plant once placed.
    // Spots on a wall get a floating shelf under them. Shelves stay in view when their wall is hidden
    // (cut away for the camera), so the plants on them can always be seen and reached.
    DECOR_SLOTS.forEach((slot, i) => {
      if (!slot.interior) return;
      const s = slot.interior;
      const parent = this.group;
      if (s.wall) {
        const shelf = new THREE.Mesh(this.geo('floatingShelf', () => floatingShelf()), material);
        const base = s.y - FLOATING_SHELF_H / T;
        if (s.wall === 'back') shelf.position.set(s.x, base, minZ + 8 / 32);
        else {
          shelf.position.set(minX + 8 / 32, base, s.z);
          shelf.rotation.y = Math.PI / 2;
        }
        shelf.castShadow = true;
        shelf.receiveShadow = true;
        parent.add(shelf);
      }
      const dish = new THREE.Mesh(this.geo('saucer', saucer), material);
      dish.position.set(s.x, s.y, s.z);
      dish.receiveShadow = true;
      parent.add(dish);
      this.slotSaucers.set(i, dish);
      const plant = new THREE.Mesh(undefined, material);
      plant.position.set(s.x, s.y, s.z);
      plant.castShadow = true;
      plant.visible = false;
      parent.add(plant);
      this.slotPlants.set(i, plant);
    });

    this.navs = [0, 1].map(
      (f) =>
        new NavGrid({
          size: 12,
          heightAt: () => floorY[f],
          walkable: (x, z) => interiorWalkable(f as Floor, x, z),
        }),
    ) as [NavGrid, NavGrid];
  }

  private geo(key: string, factory: () => VoxelModel) {
    let geo = this.geoCache.get(key);
    if (!geo) {
      geo = meshModel(factory());
      this.geoCache.set(key, geo);
    }
    return geo;
  }

  private add(model: VoxelModel, x: number, y: number, z: number, rotY = 0) {
    const mesh = new THREE.Mesh(meshModel(model), this.material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  private addWall(model: VoxelModel, x: number, z: number, rotY: number, nx: number, nz: number) {
    const mesh = this.add(model, x, 0, z, rotY);
    // Only the panes take the season; everything else is marked -1 so no snow or rain lands indoors.
    mesh.geometry.dispose();
    mesh.geometry = meshModel(model, undefined, (c) => (GLASS_COLORS.includes(c) ? Surf.Glass : -1));
    mesh.material = this.wallMaterial;
    // Walls don't cast shadows, so daylight still reaches the cutaway rooms.
    mesh.castShadow = false;
    this.walls.push({ mesh, nx, nz });
  }

  private lamp(x: number, y: number, z: number, color: number, base: number, night: number) {
    const light = new THREE.PointLight(color, base, 6, 1.6);
    light.position.set(x, y, z);
    this.group.add(light);
    this.lamps.push({ light, base, night });
  }

  /** Hides walls facing the camera; lamps glow brighter at night, and the fire burns higher when it's cold (`cozy`). */
  update(yaw: number, nightFactor: number, cozy = 0) {
    const cx = Math.sin(yaw);
    const cz = Math.cos(yaw);
    for (const w of this.walls) w.mesh.visible = w.nx * cx + w.nz * cz < 0.2;
    for (const l of this.lamps) l.light.intensity = l.base * (l === this.fire ? 1 + cozy * 0.8 : 1) + l.night * nightFactor;
  }

  /** Shows the curio cabinet (once the naturalist's journal is complete); it's solid from then on. */
  setKeepsake(on: boolean) {
    if (!on || this.keepsake.visible) return;
    this.keepsake.visible = true;
    this.navs[1].blockRect({ minX: maxX - 0.6, maxX, minZ: KEEPSAKE_Z - 0.75, maxZ: KEEPSAKE_Z + 0.75 });
  }

  /** Plants placed in the cabin; empty spots show a saucer. */
  setDecor(decor: (SpeciesId | null)[]) {
    const key = decor.join(',');
    if (key === this.decorKey) return;
    this.decorKey = key;
    for (const [i, mesh] of this.slotPlants) {
      const sp = decor[i];
      mesh.visible = !!sp;
      this.slotSaucers.get(i)!.visible = !sp;
      // Plants on counters and shelves sit in plain pots; floor spots can have a stand.
      const slot = DECOR_SLOTS[i]?.interior;
      const onFurniture = !!slot && slot.y > floorY[slot.floor] + 0.01;
      const style = potStyleFor(i, onFurniture);
      const look = plantVariant(i, sp ?? '');
      if (sp) mesh.geometry = this.geo(`plant:${sp}:${style}:${look}`, () => pottedPlant(sp, 3, style, look));
    }
  }

  /** Marker position for an inside station (stairs, door, plant spots). */
  markerPoint(id: string, out: THREE.Vector3) {
    const def = STATIONS.find((s) => s.id === id);
    if (!def || def.area !== 'inside') return null;
    const slot = def.slot !== undefined ? DECOR_SLOTS[def.slot]?.interior : undefined;
    // The way out floats just above the front door's frame.
    if (def.kind === 'exit') return out.set(def.x, floorY[0] + door.height + 0.45, def.z);
    const y = slot ? slot.y : floorY[def.floor ?? 0];
    return out.set(def.x, y + (slot ? 0.9 : MARKER_LIFT + 0.6), def.z);
  }
}
