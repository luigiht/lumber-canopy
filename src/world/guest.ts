import * as THREE from 'three';
import { meshModel, PROP_VOXEL } from '@/voxel/greedyMesh';
import { lumberjack } from '@/voxel/models/lumberjack';
import { accessory, guestQuilt, openBook } from '@/voxel/models/guests';
import { GUEST_DEFS, GUESTS, type GuestId } from '@/config/guests';
import { GUEST_BED, GUEST_ROOM, INTERIOR } from '@/config/interior';
import type { NavGrid } from './nav';

const V = PROP_VOXEL;
const SPEED = 1.8; // tiles per second: a little slower than the player, as befits a long day's walk
const STRIDE = 0.5;

const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** How a guest is posed: on their feet, sitting up in bed with a book, or asleep. */
type Pose = 'stand' | 'sit' | 'lie';

/**
 * A guest's jointed voxel figure, built like the player character (see world/character.ts) in their
 * own clothes and hat, with what they carry on their back or at their side.
 */
class GuestFigure {
  readonly group = new THREE.Group();
  readonly meshes: THREE.Mesh[] = [];
  /** Turns the whole figure over to lie down (about x), inside the group's turn about y. */
  private readonly tilt = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly head: THREE.Object3D;
  private readonly legL: THREE.Object3D;
  private readonly legR: THREE.Object3D;
  private readonly armL: THREE.Object3D;
  private readonly armR: THREE.Object3D;
  private readonly carried: THREE.Object3D;
  private readonly book: THREE.Object3D;
  private phase = 0;
  private walkBlend = 0;
  pose: Pose = 'stand';

  constructor(readonly id: GuestId, material: THREE.Material) {
    const def = GUEST_DEFS[id];
    const parts = lumberjack(def.look, def.hat);
    const mesh = (geo: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(geo, material);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.guest = true;
      this.meshes.push(m);
      return m;
    };
    const part = (geo: THREE.BufferGeometry, px: number, py: number, pz: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(px * V, py * V, pz * V);
      pivot.add(mesh(geo));
      this.body.add(pivot);
      return pivot;
    };
    part(meshModel(parts.torso), 0, 6, 0);
    this.head = part(meshModel(parts.head), 0, 12, 0);
    const legGeo = meshModel(parts.leg);
    this.legL = part(legGeo, 2, 6, 0);
    this.legR = part(legGeo, -2, 6, 0);
    this.armL = part(meshModel(parts.armL), 5, 12, 0);
    this.armR = part(meshModel(parts.armR), -5, 12, 0);
    const kit = accessory(def.accessory);
    this.carried = mesh(meshModel(kit.model));
    this.carried.position.set(kit.at[0] * V, kit.at[1] * V, kit.at[2] * V);
    this.carried.rotation.z = kit.tilt ?? 0;
    this.body.add(this.carried);
    // The book read in bed, held up in both hands.
    this.book = mesh(meshModel(openBook()));
    this.book.position.set(0, 10.6 * V, 5.4 * V);
    this.book.rotation.x = -0.6;
    this.book.visible = false;
    this.body.add(this.book);
    this.tilt.add(this.body);
    this.group.add(this.tilt);
    this.group.visible = false;
  }

  /** Animates one frame: `moved` is how far the figure walked since the last. */
  update(dt: number, time: number, moved: number, walking: boolean) {
    const lying = this.pose === 'lie';
    const sitting = this.pose === 'sit';
    const inBed = lying || sitting;
    this.carried.visible = !inBed;
    this.book.visible = sitting;
    this.tilt.rotation.x = lying ? -Math.PI / 2 : 0;
    this.phase += (moved / STRIDE) * Math.PI * 2;
    this.walkBlend += ((walking ? 1 : 0) - this.walkBlend) * (1 - Math.exp(-dt * 10));
    const w = this.walkBlend;
    const s = Math.sin(this.phase);
    if (inBed) {
      // Sitting up: legs out under the quilt, the book held up. Asleep: still, breathing slowly.
      this.legL.rotation.x = this.legR.rotation.x = sitting ? -Math.PI / 2 : 0;
      this.armL.rotation.x = this.armR.rotation.x = sitting ? -1.3 : 0;
      this.armL.rotation.z = sitting ? -0.25 : 0;
      this.armR.rotation.z = sitting ? 0.25 : 0;
      this.body.rotation.x = sitting ? -0.12 : 0;
      this.body.position.y = Math.sin(time * (sitting ? 2.2 : 1.1)) * 0.008;
      // Reading: eyes down on the page, now and then turning it with a little nod.
      this.head.rotation.x = sitting ? 0.3 + Math.max(0, Math.sin(time * 0.6)) * 0.08 : 0;
      this.head.rotation.y = 0;
      return;
    }
    this.legL.rotation.x = s * 0.7 * w;
    this.legR.rotation.x = -s * 0.7 * w;
    this.armL.rotation.x = -s * 0.5 * w;
    this.armR.rotation.x = s * 0.5 * w;
    this.armL.rotation.z = 0.06;
    this.armR.rotation.z = -0.06;
    this.body.rotation.x = 0;
    const breathe = Math.sin(time * 2.2) * 0.012 * (1 - w);
    this.body.position.y = Math.abs(Math.cos(this.phase)) * 0.05 * w + breathe;
    // Waiting: looking about the clearing; walking: looking ahead.
    const glance = Math.sin(time * 0.5 + 1) * Math.max(0, Math.sin(time * 0.21)) * 0.6;
    this.head.rotation.y = glance * (1 - w);
    this.head.rotation.x = -0.05 * w;
  }
}

/** What the guest outdoors is doing: away, walking up from the road, at the porch, going in, or leaving. */
type OutdoorState = 'away' | 'arriving' | 'waiting' | 'entering' | 'leaving';

/**
 * A guest outdoors: walks up from the road over the bridge to the porch and waits there to ask for a
 * bed; then goes in at the door, or back down to the road. Also the walk away in the morning, from
 * the door to the road. One guest at a time; each guest's figure is made the first time they come.
 */
export class OutdoorGuest {
  readonly group = new THREE.Group();
  state: OutdoorState = 'away';
  current: GuestId | null = null;
  private figure: GuestFigure | null = null;
  private readonly figures = new Map<GuestId, GuestFigure>();
  private path: [number, number][] = [];
  private x = 0;
  private z = 0;
  private y = 0;
  private yaw = 0;
  /** Someone to turn to while waiting (the player, when they come close). */
  private watch: { x: number; z: number } | null = null;

  constructor(
    private readonly nav: NavGrid,
    private readonly material: THREE.Material,
    /** Where guests come from and go back to, on the road verge. */
    private readonly road: [number, number],
    /** Where they wait to be let in, beside the porch steps. */
    readonly porch: [number, number],
    /** The foot of the porch steps, where they go in and come out. */
    private readonly door: [number, number],
  ) {
    this.group.name = 'guest';
  }

  /** Meshes to click while a guest is waiting at the porch. */
  get pickables(): THREE.Object3D[] {
    return this.state === 'waiting' && this.figure ? this.figure.meshes : [];
  }

  /** Where the guest stands, while they can be seen. */
  get position() {
    return this.figure?.group.visible ? { x: this.x, y: this.y, z: this.z } : null;
  }

  /** A guest walks up from the road to the porch. False if the way can't be found. */
  arrive(id: GuestId) {
    if (!this.walkFrom(id, this.road, this.porch)) return false;
    this.state = 'arriving';
    return true;
  }

  /** A guest already at the porch (a reload during a visit). */
  placeAtPorch(id: GuestId) {
    this.show(id, this.porch);
    this.path = [];
    this.state = 'waiting';
    this.yaw = Math.PI / 4;
  }

  /** Welcomed in: up to the door, and inside. */
  enter() {
    if (!this.figure || this.state === 'away') return;
    this.path = this.nav.findPath([this.x, this.z], this.door) ?? [];
    this.state = 'entering';
  }

  /** Turned away, or tired of waiting: back down to the road. */
  leave() {
    if (!this.figure || this.state === 'away') return;
    this.path = this.nav.findPath([this.x, this.z], this.road) ?? [];
    this.state = 'leaving';
  }

  /** The morning after: out of the door and away down to the road. */
  depart(id: GuestId) {
    if (!this.walkFrom(id, this.door, this.road)) return;
    this.state = 'leaving';
  }

  /** Gone at once (another game loaded). */
  hide() {
    if (this.figure) this.figure.group.visible = false;
    this.path = [];
    this.state = 'away';
    this.current = null;
  }

  update(dt: number, time: number, player: { x: number; z: number } | null) {
    const f = this.figure;
    if (!f || this.state === 'away') return;
    let moved = 0;
    if (this.path.length) {
      const [tx, tz] = this.path[0];
      const dx = tx - this.x;
      const dz = tz - this.z;
      const dist = Math.hypot(dx, dz);
      const step = SPEED * dt;
      if (dist <= step) {
        this.x = tx;
        this.z = tz;
        moved = dist;
        this.path.shift();
      } else {
        this.x += (dx / dist) * step;
        this.z += (dz / dist) * step;
        moved = step;
      }
      if (dist > 1e-4) this.yaw += angleDelta(this.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-dt * 10));
    } else if (this.state === 'arriving') {
      this.state = 'waiting';
    } else if (this.state === 'entering' || this.state === 'leaving') {
      this.hide();
      return;
    }
    if (this.state === 'waiting') {
      // Turn to the player when they come up, otherwise look out over the clearing.
      this.watch = player && Math.hypot(player.x - this.x, player.z - this.z) < 4 ? player : null;
      const want = this.watch ? Math.atan2(this.watch.x - this.x, this.watch.z - this.z) : Math.PI / 4;
      this.yaw += angleDelta(this.yaw, want) * (1 - Math.exp(-dt * 4));
    }
    this.y += (this.nav.heightAt(this.x, this.z) - this.y) * (1 - Math.exp(-dt * 16));
    f.update(dt, time, moved, this.path.length > 0);
    f.group.position.set(this.x, this.y, this.z);
    f.group.rotation.y = this.yaw;
  }

  private walkFrom(id: GuestId, from: [number, number], to: [number, number]) {
    const path = this.nav.findPath(from, to);
    if (!path) return false;
    this.show(id, from);
    this.path = path;
    return true;
  }

  private show(id: GuestId, at: [number, number]) {
    if (this.figure && this.figure.id !== id) this.figure.group.visible = false;
    let f = this.figures.get(id);
    if (!f) {
      f = new GuestFigure(id, this.material);
      this.figures.set(id, f);
      this.group.add(f.group);
    }
    this.figure = f;
    this.current = id;
    f.pose = 'stand';
    [this.x, this.z] = at;
    this.y = this.nav.heightAt(this.x, this.z);
    f.group.position.set(this.x, this.y, this.z);
    f.group.visible = true;
  }
}

/**
 * A guest staying the night, in the guest bedroom (inside the cabin's interior group): sitting up in
 * bed with a book until bedtime, then asleep under the quilt until they set off.
 */
export class IndoorGuest {
  readonly group = new THREE.Group();
  current: GuestId | null = null;
  private figure: GuestFigure | null = null;
  private readonly figures = new Map<GuestId, GuestFigure>();
  private readonly quilt: THREE.Mesh;

  constructor(private readonly material: THREE.Material) {
    this.group.name = 'guestInside';
    this.quilt = new THREE.Mesh(meshModel(guestQuilt()), material);
    this.quilt.castShadow = true;
    this.quilt.receiveShadow = true;
    this.quilt.position.set(GUEST_BED.x, INTERIOR.floorY[1], INTERIOR.minZ + 34 / 32);
    this.quilt.visible = false;
    this.quilt.userData.guest = true;
    this.group.add(this.quilt);
  }

  /** Meshes to click (the guest, and the quilt over them). */
  get pickables(): THREE.Object3D[] {
    return this.figure?.group.visible ? [...this.figure.meshes, this.quilt] : [];
  }

  /** Who's staying in the guest bedroom, or nobody. */
  set(id: GuestId | null) {
    if (id === this.current) return;
    if (this.figure) this.figure.group.visible = false;
    this.current = id;
    this.figure = null;
    this.quilt.visible = !!id;
    if (!id) return;
    let f = this.figures.get(id);
    if (!f) {
      f = new GuestFigure(id, this.material);
      this.figures.set(id, f);
      this.group.add(f.group);
    }
    f.group.visible = true;
    this.figure = f;
  }

  /** Reading until bedtime, asleep after it (and until morning). */
  update(dt: number, time: number, hour: number) {
    const f = this.figure;
    if (!f) return;
    const asleep = hour >= GUESTS.bedtime || hour < GUESTS.departHour;
    f.pose = asleep ? 'lie' : 'sit';
    const p = asleep ? GUEST_ROOM.lie : GUEST_ROOM.sit;
    f.group.position.set(p.x, p.y, p.z);
    f.group.rotation.y = 0;
    f.update(dt, time, 0, false);
  }
}
