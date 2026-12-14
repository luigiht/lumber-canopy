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
  islandShelf,
  FLOATING_SHELF_H,
  GLASS_COLORS,
} from '@/voxel/models/interior';
import { toonMaterial } from '@/engine/toon';
import { giftParcel, keepsake as keepsakeModel } from '@/voxel/models/guests';
import type { KeepsakeId } from '@/config/guests';
import { Surf } from '@/voxel/surfaces';
import { plantVariant, pottedPlant, potStyleFor, pottingTable } from '@/voxel/models/stations';
import {
  ARMCHAIR,
  BOOKCASE,
  GARDEN_ROOM,
  GUEST_BED,
  GUEST_KEEPSAKES,
  GUEST_ROOM,
  INTERIOR,
  KITCHEN_UPGRADED,
  KITCHEN_RACK,
  LOUNGE,
  PLANT_STAND,
  READING_CHAIR,
  SIDE_TABLE,
  WING_LIVING,
  interiorWalkable,
  slotLayout,
  type Floor,
  type InteriorSlot,
} from '@/config/interior';
import { DECOR_SLOTS, STATIONS, setUpgradedSlots } from '@/config/stations';
import type { SpeciesId } from '@/game/plants';
import { NavGrid } from './nav';

const T = 16;
const V = 1 / T;
const { minX, maxX, minZ, maxZ, wallThickness: WT, wallHeight, floorY, loftEdgeZ, kitchenX, stairs: ST, door, wing: WING } = INTERIOR;
/** The garden room's rug (the old living area, once the cabin is upgraded): sage with a terracotta border. */
const C_GARDEN_RUG = { main: 0x6b7f4a, border: 0xb5653a };
/** The living-room rug: forest green with a gold pattern. */
const C_RUG = { main: 0x3a5029, border: 0xc49a3a };

/** Marker heights above each inside station's floor. */
const MARKER_LIFT = 1.0;
/** Where the curio cabinet stands along the loft's right-hand wall (between the wardrobe and the stairs). */
const KEEPSAKE_Z = -2.3;
/** What the curio cabinet blocks on the loft floor once it's there. */
const KEEPSAKE_RECT = { minX: maxX - 0.6, maxX, minZ: KEEPSAKE_Z - 0.75, maxZ: KEEPSAKE_Z + 0.75 };

interface Wall {
  mesh: THREE.Object3D;
  /** Outward normal on the ground plane. */
  nx: number;
  nz: number;
  /**
   * The old left wall once the wing is built: a partition between the rooms. It also hides while the
   * player is in the wing, so they're never behind it.
   */
  partition?: boolean;
  /**
   * An inside wall (the loft's corridor wall): while cut away for the camera, a low stub of it stays,
   * so the rooms and their doors still read.
   */
  stub?: THREE.Object3D;
}

/**
 * The cabin interior: a cutaway two-floor room set (living room and kitchen downstairs, bedroom in
 * the loft) with furniture, warm lamps and plant spots. The walls between the camera and the room
 * hide automatically, like a dollhouse. Each floor has its own nav grid. The cabin upgrade adds a
 * wing beyond the left wall (`setExpanded`): the living room moves into it downstairs, the old living
 * area becomes a garden room, and upstairs a corridor leads to the bedroom and the wing's guest bedroom.
 */
export class Interior {
  readonly group = new THREE.Group();
  /** Floor meshes for click-to-walk; `userData.floor` says which level. */
  readonly pickables: THREE.Mesh[] = [];
  /** One per floor; replaced (larger) when the wing is built. */
  navs: [NavGrid, NavGrid];
  /** The wing is built (the cabin upgrade is done). */
  expanded = false;
  private readonly walls: Wall[] = [];
  /** The left wall: given doorways and turned into a partition when the wing is built. */
  private leftWall!: Wall;
  /** The wing's plant spots (saucers, plants and shelves), hidden until it's built. */
  private readonly wingSlotObjects: THREE.Object3D[] = [];
  /** Furniture only in the original layout: the living room's (it moves into the wing) and the loft's reading chair. */
  private readonly openPlanOnly: THREE.Object3D[] = [];
  private readonly slotShelves = new Map<number, THREE.Mesh>();
  /** The ground floor's planks and kitchen tiles: the tiles reach further in once the cabin is upgraded. */
  private groundFloor!: THREE.Mesh;
  /** Furniture the cabin upgrade moves to another wall (see `setExpanded`). */
  private movable!: { bookcase: THREE.Object3D; loungeTable: THREE.Object3D; stand: THREE.Object3D };
  private readonly lamps: { light: THREE.PointLight; base: number; night: number }[] = [];
  private fire: { light: THREE.PointLight; base: number; night: number } | null = null;
  /** Walls use their own material: their window panes frost over and catch raindrops. */
  private readonly wallMaterial = toonMaterial({}, {});
  private readonly slotPlants = new Map<number, THREE.Mesh>();
  private readonly slotSaucers = new Map<number, THREE.Mesh>();
  private readonly geoCache = new Map<string, THREE.BufferGeometry>();
  private decorKey = '';
  private readonly keepsake: THREE.Object3D;
  /** The wing's outer walls that guests' pictures hang on (set once the wing is built). */
  private readonly wingWalls = new Map<'wingBack' | 'wingLeft', Wall>();
  /** Guests' keepsakes, made with the wing and shown once each guest has stayed (see `setGuestKeepsakes`). */
  private readonly guestKeepsakes = new Map<KeepsakeId, { mesh: THREE.Object3D; wall?: Wall }>();
  private keepsakesShown = new Set<KeepsakeId>();
  /** A guest's thank-you gift on the guest bedroom's chest. */
  private guestGift: THREE.Object3D | null = null;
  private guestGiftShown = false;

  constructor(private readonly material: THREE.Material) {
    this.group.name = 'interior';
    this.group.visible = false;
    // The plant spot stations start out where the original layout has them.
    setUpgradedSlots(false);

    // Floors.
    const W = Math.round((maxX - minX) * T);
    const D = Math.round((maxZ - minZ) * T);
    const ground = this.add(groundFloor(W, D, Math.round((kitchenX - minX) * T)), 0, 0, 0);
    this.groundFloor = ground;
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
    this.leftWall = this.addWall(wall(lenZ, h, this.leftWallOpenings()), minX - WT / 2, 0, Math.PI / 2, -1, 0);
    this.addWall(wall(lenZ, h, [win(-2.2, zFrom, 1.3), win(-2.0, zFrom, 4.3), win(1.6, zFrom, 1.3, 14)]), maxX + WT / 2, 0, -Math.PI / 2, 1, 0);

    // Living room: sofa against the back wall, a stone fireplace on the left wall, a reading corner.
    // Its sofa, fireplace and seats move into the wing with the cabin upgrade (see `setExpanded`).
    const g = floorY[0];
    const openPlan = (o: THREE.Object3D) => this.openPlanOnly.push(o);
    openPlan(this.add(rug(60, 40, C_RUG.main, C_RUG.border), -2.4, g, -1.2));
    openPlan(this.add(sofa(), -2.5, g, minZ + 15 / 32));
    openPlan(this.add(coffeeTable(), -2.5, g, -1.47));
    openPlan(this.add(fireplace(Math.round(wallHeight * T)), minX + 8 / 16, g, 0.7));
    openPlan(this.add(armchair(), ARMCHAIR.x, g, ARMCHAIR.z, ARMCHAIR.facing)); // turned to the coffee table's corner
    this.add(bookshelf(), -0.35, g, minZ + 7 / 32);
    this.add(sideTable(), SIDE_TABLE.x, g, SIDE_TABLE.z);
    // A low bookcase between the fireplace and the front corner, two plant spots on top.
    const bookcase = this.add(lowBookshelf(32), minX + 7 / 32, g, BOOKCASE.z, Math.PI / 2);
    // A lounge chair and ottoman inside the front door, facing the fire, with a small table on the
    // chair's right.
    openPlan(this.add(loungeChair(), LOUNGE.chair.x, g, LOUNGE.chair.z, LOUNGE.facing));
    openPlan(this.add(ottoman(), LOUNGE.ottoman.x, g, LOUNGE.ottoman.z, LOUNGE.facing));
    const loungeTable = this.add(smallTable(Math.round(LOUNGE.table.top * T)), LOUNGE.table.x, g, LOUNGE.table.z);
    this.lamp(SIDE_TABLE.x, g + 0.9, SIDE_TABLE.z, 0xffb060, 0.3, 2);
    this.lamp(minX + 1.2, g + 0.6, 0.7, 0xff8a3a, 1.4, 5); // the fire's glow
    // A stepped plant stand on the left wall, the low step toward the front.
    const stand = this.add(plantStand(Math.round(PLANT_STAND.low * T), Math.round(PLANT_STAND.high * T)), minX + 9 / 32, g, PLANT_STAND.z, Math.PI / 2);
    // These stood against the old left wall (or beside the lounge chair); the cabin upgrade moves them.
    this.movable = { bookcase, loungeTable, stand };
    this.fire = this.lamps[this.lamps.length - 1];

    // Kitchen.
    const cw = Math.round((4.95 - 1.45) * T);
    this.add(counter(cw), 1.45 + cw / T / 2, g, minZ + 10 / 32);
    this.add(wallShelf(48), 3.2, g + 2.05, minZ + 5 / 32);
    // The cabin upgrade swaps these for a longer table seating four (see `setExpanded`).
    openPlan(this.add(table(), 2.3, g, 0.85));
    openPlan(this.add(chair(), 2.3, g, 0.05));
    openPlan(this.add(chair(), 2.3, g, 1.65, Math.PI));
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
    openPlan(this.add(armchair(), READING_CHAIR.open.x, l, READING_CHAIR.open.z, Math.PI));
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
    // The wing's spots are made now too, but stay hidden until it's built.
    DECOR_SLOTS.forEach((slot, i) => {
      if (!slot.interior) return;
      const s = slot.interior;
      const wingSpot = !!s.expansion;
      if (s.wall) {
        const shelf = new THREE.Mesh(this.geo('floatingShelf', () => floatingShelf()), material);
        shelf.castShadow = true;
        shelf.receiveShadow = true;
        shelf.visible = !wingSpot;
        if (wingSpot) this.wingSlotObjects.push(shelf);
        this.group.add(shelf);
        this.slotShelves.set(i, shelf);
      }
      const dish = new THREE.Mesh(this.geo('saucer', saucer), material);
      dish.receiveShadow = true;
      dish.visible = !wingSpot;
      this.group.add(dish);
      this.slotSaucers.set(i, dish);
      const plant = new THREE.Mesh(undefined, material);
      plant.castShadow = true;
      plant.visible = false;
      this.group.add(plant);
      this.slotPlants.set(i, plant);
      this.placeSlot(i, s);
    });

    this.navs = this.makeNavs(false);
  }

  /** Puts a plant spot's saucer, plant and any shelf where `s` has it. */
  private placeSlot(i: number, s: InteriorSlot) {
    const shelf = this.slotShelves.get(i);
    if (shelf && s.wall) {
      const base = s.y - FLOATING_SHELF_H / T;
      if (s.wall === 'back') shelf.position.set(s.x, base, minZ + 8 / 32);
      else {
        shelf.position.set((s.expansion ? WING.minX : minX) + 8 / 32, base, s.z);
        shelf.rotation.y = Math.PI / 2;
      }
    }
    this.slotSaucers.get(i)?.position.set(s.x, s.y, s.z);
    this.slotPlants.get(i)?.position.set(s.x, s.y, s.z);
  }

  /** A nav grid per floor; with the wing, wide enough to reach it (grids are centred on the origin). */
  private makeNavs(expanded: boolean) {
    const navs = [0, 1].map(
      (f) =>
        new NavGrid({
          size: expanded ? 20 : 12,
          heightAt: () => floorY[f],
          walkable: (x, z) => interiorWalkable(f as Floor, x, z, expanded),
        }),
    ) as [NavGrid, NavGrid];
    if (this.keepsake?.visible) navs[1].blockRect(KEEPSAKE_RECT);
    return navs;
  }

  /** The left wall's windows, above the low bookcases downstairs and in the loft. It runs backwards along z. */
  private leftWallOpenings() {
    const at = (centre: number, bottom: number) => {
      const c = Math.round((-centre - minZ) * T);
      return { from: c - 9, to: c + 9, bottom: Math.round(bottom * T), top: Math.round(bottom * T) + 18 };
    };
    return [at(BOOKCASE.z, 1.6), { ...at(-2.6, 4.7), top: Math.round(4.7 * T) + 14 }];
  }

  /**
   * Builds the wing the cabin upgrade adds and rearranges the cabin around it: doorways through the
   * old left wall (which stays, now a partition), the wing's floors and outer walls, and its plant
   * spots. The living room moves into the wing downstairs (the fireplace against the partition), the
   * old living area becomes the garden room, and upstairs a corridor along the railing leads from the
   * stairs to a door into the bedroom and, at its end, the guest bedroom's door through the partition.
   * One way: once built it stays. Returns whether anything changed.
   */
  setExpanded(on: boolean) {
    if (!on || this.expanded) return false;
    this.expanded = true;
    const h = Math.round(wallHeight * T);
    const lenZ = Math.round((maxZ - minZ) * T);
    const g = floorY[0];
    const l = floorY[1];

    // The old left wall comes down downstairs, opening the living room onto the garden room. Upstairs
    // it stays between the bedrooms (over the loft only), with the guest bedroom's door at the
    // corridor's end; its loft window is walled up, as it would look from one bedroom into the other.
    // While cut away for the camera (or the player is in the wing, behind it), a half-wall stays.
    const partLen = Math.round((loftEdgeZ - minZ) * T);
    const partH = Math.round((wallHeight - l) * T);
    const guestDoor = {
      from: Math.round((loftEdgeZ - WING.loftDoor.z1) * T),
      to: Math.round((loftEdgeZ - WING.loftDoor.z0) * T),
      bottom: 0,
      top: Math.round(WING.doorHeight * T),
      door: true,
    };
    const old = this.leftWall.mesh as THREE.Mesh;
    old.geometry.dispose();
    old.geometry = meshModel(wall(partLen, partH, [guestDoor]), undefined, (c) => (GLASS_COLORS.includes(c) ? Surf.Glass : -1));
    old.position.set(minX - WT / 2, l, (minZ + loftEdgeZ) / 2);
    this.leftWall.partition = true;
    this.leftWall.stub = this.add(wall(partLen, 26, [guestDoor]), minX - WT / 2, l, (minZ + loftEdgeZ) / 2, Math.PI / 2);
    this.leftWall.stub.castShadow = false;
    this.leftWall.stub.visible = false;

    // Floors: planks downstairs, the loft over the back half, with its railing.
    const ww = Math.round((minX - WT - WING.minX) * T);
    const wx = (WING.minX + minX - WT) / 2;
    const D = Math.round((maxZ - minZ) * T);
    const ground = this.add(groundFloor(ww, D, ww), wx, 0, 0);
    ground.userData.floor = 0;
    this.pickables.push(ground as THREE.Mesh);
    // Floorboards where the old wall stood downstairs.
    const seam = this.add(groundFloor(Math.round(WT * T), D, D), minX - WT / 2, 0, 0);
    seam.userData.floor = 0;
    this.pickables.push(seam as THREE.Mesh);
    const loft = this.add(loftFloor(ww, Math.round((loftEdgeZ - minZ) * T)), wx, l - 4 * V, (minZ + loftEdgeZ) / 2);
    loft.userData.floor = 1;
    this.pickables.push(loft as THREE.Mesh);
    const loftSeam = this.add(loftFloor(Math.round(WT * T), partLen), minX - WT / 2, l - 4 * V, (minZ + loftEdgeZ) / 2);
    loftSeam.userData.floor = 1;
    this.pickables.push(loftSeam);
    // The guest bedroom gets a wall along the loft's edge rather than a railing, for some privacy from
    // the living room below. Like the corridor wall, it drops to a half-wall while cut away for the camera.
    const edgeWall = this.addWall(wall(ww, Math.round((wallHeight - l) * T), []), wx, loftEdgeZ - WT / 2, 0, 0, 1, l);
    edgeWall.stub = this.add(wall(ww, 26, []), wx, l, loftEdgeZ - WT / 2);
    edgeWall.stub.castShadow = false;
    edgeWall.stub.visible = false;

    // Outer walls: the wing's left wall (the fireplace's chimney between two windows downstairs, one
    // in the guest bedroom), and its
    // stretch of the back and front walls. Openings are given along each wall's own length (the left
    // wall runs backwards along z, the front one along -x).
    const sideLen = Math.round((minX - WING.minX + WT) * T);
    const win = (c: number, bottom: number, width = 18, height = 18) => ({ from: c - width / 2, to: c + width / 2, bottom: Math.round(bottom * T), top: Math.round(bottom * T) + height });
    const alongZ = (z: number) => Math.round((-z - minZ) * T);
    this.wingWalls.set(
      'wingLeft',
      this.addWall(wall(lenZ, h, [win(alongZ(WING_LIVING.bookcase.z), 1.6), win(alongZ(WING_LIVING.frontBookcase.z), 1.6), win(alongZ(-2.0), 4.6, 18, 14)]), WING.minX - WT / 2, 0, Math.PI / 2, -1, 0),
    );
    const sideX = WING.minX - WT + sideLen / T / 2;
    this.wingWalls.set('wingBack', this.addWall(wall(sideLen, h, [win(Math.round(sideLen * 0.45), 1.5), win(Math.round(sideLen * 0.5), 4.4, 18, 14)]), sideX, minZ - WT / 2, 0, 0, -1));
    this.addWall(wall(sideLen, h, [win(Math.round(sideLen * 0.6), 1.3)]), sideX, maxZ + WT / 2, Math.PI, 0, 1);

    // The old living room's sofa, fireplace and seats (and the loft's reading chair) make way.
    for (const o of this.openPlanOnly) o.visible = false;

    // Living room, in the wing and open to the garden room: the fireplace against the wing's outer
    // wall, facing the sofa (its back to the garden room) across a coffee table; a lounge chair and
    // ottoman face the fire from the front corner and an armchair from under the loft.
    const L = WING_LIVING;
    this.add(rug(30, 56, C_RUG.main, C_RUG.border), L.coffeeTable.x + 0.2, g, L.coffeeTable.z);
    this.add(fireplace(h), L.fire.x, g, L.fire.z);
    this.add(sofa(), L.sofa.x, g, L.sofa.z, -Math.PI / 2);
    this.add(coffeeTable(), L.coffeeTable.x, g, L.coffeeTable.z, Math.PI / 2);
    this.add(armchair(), L.armchair.x, g, L.armchair.z, L.armchair.facing);
    this.add(loungeChair(), L.lounge.chair.x, g, L.lounge.chair.z, L.lounge.facing);
    this.add(ottoman(), L.lounge.ottoman.x, g, L.lounge.ottoman.z, L.lounge.facing);
    this.add(smallTable(Math.round(L.table.top * T)), L.table.x, g, L.table.z);
    this.add(lowBookshelf(32), WING.minX + 7 / 32, g, L.bookcase.z, Math.PI / 2);
    this.add(lowBookshelf(Math.round(L.frontBookcase.length * T)), WING.minX + 7 / 32, g, L.frontBookcase.z, Math.PI / 2);
    this.lamp(-7.6, g + 2.4, -1.6, 0xffc47a, 0.35, 3);
    // The fire's glow moves with the fireplace.
    this.fire?.light.position.set(L.fire.x + 0.7, g + 0.6, L.fire.z);

    // The low bookcase that stood by the old fireplace goes under the living room's back window.
    this.movable.bookcase.position.set(L.backBookcase.x, g, minZ + 7 / 32);
    this.movable.bookcase.rotation.y = 0;

    // Garden room, in the old living area: a potting bench under the back window where the sofa
    // stood, and the plant stand (off the old wall) under the front window with its low step to the
    // right. The small table from beside the old lounge chair becomes an end table by the sofa.
    this.add(rug(56, 40, C_GARDEN_RUG.main, C_GARDEN_RUG.border), -2.4, g, -1.2);
    this.add(pottingTable(), GARDEN_ROOM.bench.x, g, minZ + 7 / 16);
    this.movable.stand.position.set(GARDEN_ROOM.plantStand.x, g, maxZ - 9 / 32);
    this.movable.stand.rotation.y = Math.PI;
    this.movable.loungeTable.position.set(L.endTable.x, g, L.endTable.z);

    // Kitchen: its tiles reach further in, a longer dining table seats four (two chairs a side), and
    // an open shelving unit stands where the tiles begin, a divider with plants on top and vases on
    // its shelves between the kitchen and the garden room.
    const K = KITCHEN_UPGRADED;
    this.groundFloor.geometry.dispose();
    this.groundFloor.geometry = meshModel(groundFloor(Math.round((maxX - minX) * T), D, Math.round((K.floorFromX - minX) * T)));
    this.add(table(Math.round(K.table.width * T)), K.table.x, g, K.table.z);
    for (const dx of K.chairs) {
      this.add(chair(), K.table.x + dx, g, K.table.z - 0.8);
      this.add(chair(), K.table.x + dx, g, K.table.z + 0.8, Math.PI);
    }
    this.add(islandShelf(Math.round(K.divider.length * T), Math.round(K.divider.top * T)), K.divider.x, g, K.divider.z, Math.PI / 2);

    // Upstairs: the corridor wall closes the bedroom off from a corridor along the railing, with the
    // bedroom's door near the stairs. It stands on the loft floor, up to the top of the outer walls.
    const C = WING.corridor;
    const wallLen = Math.round((maxX - minX) * T);
    const wallH = Math.round((wallHeight - l) * T);
    const bedroomDoor = {
      from: Math.round((C.door.x0 - minX) * T),
      to: Math.round((C.door.x1 - minX) * T),
      bottom: 0,
      top: Math.round(WING.doorHeight * T),
      door: true,
    };
    const corridor = this.addWall(wall(wallLen, wallH, [bedroomDoor]), (minX + maxX) / 2, C.z, 0, 0, 1, l);
    // The stub is a half-wall, tall enough to stand out behind the railing (the doorway a notch in it)
    // while the bedroom stays in view over it.
    corridor.stub = this.add(wall(wallLen, 26, [bedroomDoor]), (minX + maxX) / 2, l, C.z);
    corridor.stub.castShadow = false;
    corridor.stub.visible = false;
    this.add(armchair(), READING_CHAIR.corridor.x, l, READING_CHAIR.corridor.z, Math.PI);

    // Guest bedroom: a bed with its head to the back wall, a bedside table (its top is a plant spot),
    // and a low chest by the partition with the lamp on it. Its door is at the corridor's end.
    this.add(rug(36, 22, 0x7a4a5e, 0xd2c4a0), GUEST_BED.x, l, -1.2);
    this.add(bed(), GUEST_BED.x, l, minZ + 34 / 32);
    this.add(nightstand(), GUEST_BED.nightstandX, l, minZ + 10 / 32);
    const chestZ = minZ + 9 / 32;
    this.add(sideboard(16), GUEST_BED.chestX, l, chestZ);
    this.add(tableLamp(), GUEST_BED.chestX + 0.2, l + 12 / 16, chestZ);
    this.lamp(GUEST_BED.chestX, l + 1.2, chestZ + 0.3, 0xffb060, 0.3, 3);

    // Guests' keepsakes and thank-you gifts: there once a guest has stayed (see `setGuestKeepsakes`
    // and `setGuestGift`). Pictures on the wing's walls are cut away with their wall.
    for (const [id, k] of Object.entries(GUEST_KEEPSAKES) as [KeepsakeId, (typeof GUEST_KEEPSAKES)[KeepsakeId]][]) {
      const mesh = this.add(keepsakeModel(id), k.x, k.y, k.z, k.face);
      mesh.castShadow = !k.wall;
      mesh.visible = false;
      this.guestKeepsakes.set(id, { mesh, wall: k.wall ? this.wingWalls.get(k.wall) : undefined });
    }
    this.guestGift = this.add(giftParcel(), GUEST_ROOM.gift.x, GUEST_ROOM.gift.y, GUEST_ROOM.gift.z, -0.2);
    this.applyGuestThings();

    // Plant spots: the wing's appear, and those the new layout moves go to their new places.
    for (const o of this.wingSlotObjects) o.visible = true;
    DECOR_SLOTS.forEach((d, i) => d.interior?.upgraded && this.placeSlot(i, slotLayout(d.interior, true)));
    setUpgradedSlots(true);
    this.decorKey = '';
    this.navs = this.makeNavs(true);
    return true;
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

  private addWall(model: VoxelModel, x: number, z: number, rotY: number, nx: number, nz: number, y = 0): Wall {
    const mesh = this.add(model, x, y, z, rotY);
    // Only the panes take the season; everything else is marked -1 so no snow or rain lands indoors.
    mesh.geometry.dispose();
    mesh.geometry = meshModel(model, undefined, (c) => (GLASS_COLORS.includes(c) ? Surf.Glass : -1));
    mesh.material = this.wallMaterial;
    // Walls don't cast shadows, so daylight still reaches the cutaway rooms.
    mesh.castShadow = false;
    const w: Wall = { mesh, nx, nz };
    this.walls.push(w);
    return w;
  }

  private lamp(x: number, y: number, z: number, color: number, base: number, night: number) {
    const light = new THREE.PointLight(color, base, 6, 1.6);
    light.position.set(x, y, z);
    this.group.add(light);
    this.lamps.push({ light, base, night });
  }

  /**
   * Hides walls facing the camera; lamps glow brighter at night, and the fire burns higher when it's
   * cold (`cozy`). The partition to the wing also hides while the player (at `playerX`) is in the wing.
   */
  update(yaw: number, nightFactor: number, cozy = 0, playerX = 0) {
    const cx = Math.sin(yaw);
    const cz = Math.cos(yaw);
    for (const w of this.walls) {
      w.mesh.visible = w.nx * cx + w.nz * cz < 0.2 && !(w.partition && playerX < minX);
      if (w.stub) w.stub.visible = !w.mesh.visible;
    }
    for (const l of this.lamps) l.light.intensity = l.base * (l === this.fire ? 1 + cozy * 0.8 : 1) + l.night * nightFactor;
    for (const [id, k] of this.guestKeepsakes) k.mesh.visible = this.keepsakesShown.has(id) && (!k.wall || k.wall.mesh.visible);
  }

  /** The keepsakes guests have left (each guest's, once they've stayed a night). */
  setGuestKeepsakes(ids: KeepsakeId[]) {
    this.keepsakesShown = new Set(ids);
    this.applyGuestThings();
  }

  /** A guest's thank-you gift waiting on the guest bedroom's chest. */
  setGuestGift(on: boolean) {
    this.guestGiftShown = on;
    this.applyGuestThings();
  }

  /** Shows what guests have left (nothing until the wing is built: it's made with it). */
  private applyGuestThings() {
    for (const [id, k] of this.guestKeepsakes) k.mesh.visible = this.keepsakesShown.has(id) && (!k.wall || k.wall.mesh.visible);
    if (this.guestGift) this.guestGift.visible = this.guestGiftShown;
  }

  /** Shows the curio cabinet (once the naturalist's journal is complete); it's solid from then on. */
  setKeepsake(on: boolean) {
    if (!on || this.keepsake.visible) return;
    this.keepsake.visible = true;
    this.navs[1].blockRect(KEEPSAKE_RECT);
  }

  /** Plants placed in the cabin; empty spots show a saucer. */
  setDecor(decor: (SpeciesId | null)[]) {
    const key = decor.join(',');
    if (key === this.decorKey) return;
    this.decorKey = key;
    for (const [i, mesh] of this.slotPlants) {
      // The wing's spots stay hidden until it's built.
      const sp = !DECOR_SLOTS[i]?.expansion || this.expanded ? decor[i] : null;
      const open = !DECOR_SLOTS[i]?.expansion || this.expanded;
      mesh.visible = !!sp;
      this.slotSaucers.get(i)!.visible = open && !sp;
      // Plants on counters and shelves sit in plain pots; floor spots can have a stand.
      const slot = DECOR_SLOTS[i]?.interior && slotLayout(DECOR_SLOTS[i].interior!, this.expanded);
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
    const base = def.slot !== undefined ? DECOR_SLOTS[def.slot]?.interior : undefined;
    const slot = base && slotLayout(base, this.expanded);
    // The way out floats just above the front door's frame.
    if (def.kind === 'exit') return out.set(def.x, floorY[0] + door.height + 0.45, def.z);
    const y = slot ? slot.y : floorY[(def.floor ?? 0) as 0 | 1];
    return out.set(def.x, y + (slot ? 0.9 : MARKER_LIFT + 0.6), def.z);
  }
}
