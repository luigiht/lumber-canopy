import * as THREE from 'three';
import { meshModel, PROP_VOXEL } from '@/voxel/greedyMesh';
import { bird as birdModel } from '@/voxel/models/bird';

const V = PROP_VOXEL;
/** A touch bigger than life, so it reads at the usual zoom. */
const SCALE = 1.4;
/** Tiles per second in flight. */
const FLY_SPEED = 5;
/** How long a fed bird is gone fetching its gift, in seconds. */
const FETCH_AWAY = 4.5;
/** How long it lingers after dropping its gift, before flying off. */
const LINGER = 1.6;

export type BirdState = 'away' | 'arriving' | 'perched' | 'fetching' | 'returning' | 'lingering' | 'leaving';

export interface BirdPerch {
  x: number;
  y: number;
  z: number;
}

interface Flight {
  from: THREE.Vector3;
  ctrl: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  duration: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * A songbird that visits the cabin: it flies in along a curve, hops and pecks on its perch, and when
 * fed flies off and comes back with a gift, then leaves. The game decides when (see game/actions.ts).
 */
export class Bird {
  readonly group = new THREE.Group();
  state: BirdState = 'away';
  private perch: BirdPerch | null = null;
  private flight: Flight | null = null;
  private wait = 0;
  private onReturn: (() => void) | null = null;
  private yaw = 0;
  private hopAt = 0;
  private hop = 0;
  private peck = 0;
  private readonly body = new THREE.Group();
  private readonly wings: THREE.Object3D[] = [];
  private readonly tail: THREE.Object3D;
  private readonly meshes: THREE.Mesh[] = [];

  constructor(
    material: THREE.Material,
    private readonly perches: BirdPerch[],
  ) {
    const parts = birdModel();
    const part = (geo: THREE.BufferGeometry, px: number, py: number, pz: number) => {
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = true;
      mesh.userData.bird = true;
      this.meshes.push(mesh);
      const pivot = new THREE.Group();
      pivot.position.set(px * V, py * V, pz * V);
      pivot.add(mesh);
      this.body.add(pivot);
      return pivot;
    };
    part(meshModel(parts.body), 0, 0, 0);
    const wingGeo = meshModel(parts.wing);
    this.wings.push(part(wingGeo, -2.5, 5, -1), part(wingGeo, 2.5, 5, -1));
    this.tail = part(meshModel(parts.tail), 0, 3.5, -3);
    this.body.scale.setScalar(SCALE);
    this.group.add(this.body);
    this.group.name = 'bird';
    this.group.visible = false;
  }

  /** Meshes that can be clicked (only while it's waiting on its perch). */
  get pickables(): THREE.Object3D[] {
    return this.state === 'perched' ? this.meshes : [];
  }

  /** Waiting on its perch to be fed. */
  get here() {
    return this.state === 'perched';
  }

  get x() {
    return this.group.position.x;
  }

  get y() {
    return this.group.position.y;
  }

  get z() {
    return this.group.position.z;
  }

  /** The perch it's on, by index in the list it was given. */
  get perchIndex() {
    return this.perch ? this.perches.indexOf(this.perch) : -1;
  }

  /** Flies in to a random perch. False if a bird is already about. */
  arrive() {
    if (this.state !== 'away' || !this.perches.length) return false;
    this.perch = this.perches[Math.floor(Math.random() * this.perches.length)];
    const to = new THREE.Vector3(this.perch.x, this.perch.y, this.perch.z);
    this.flyTo(this.skyPoint(to), to);
    this.state = 'arriving';
    this.group.visible = true;
    return true;
  }

  /** Flies away (it's waited long enough, or it's done). */
  leave() {
    if (this.state === 'away' || this.state === 'leaving') return;
    const from = this.group.position.clone();
    this.flyTo(from, this.skyPoint(from));
    this.state = 'leaving';
  }

  /** Fed: flies off, comes back to its perch, and `onReturn` fires when it lands; then it leaves. */
  fetch(onReturn: () => void) {
    if (this.state !== 'perched') return false;
    const from = this.group.position.clone();
    this.flyTo(from, this.skyPoint(from));
    this.onReturn = onReturn;
    this.state = 'fetching';
    return true;
  }

  /** Somewhere high up and far off, roughly away from the camera's side, to fly to or from. */
  private skyPoint(near: THREE.Vector3) {
    const a = -Math.PI * 0.75 + (Math.random() - 0.5) * 1.6;
    return new THREE.Vector3(near.x + Math.cos(a) * 14, near.y + 9, near.z + Math.sin(a) * 14);
  }

  private flyTo(from: THREE.Vector3, to: THREE.Vector3) {
    const ctrl = from.clone().lerp(to, 0.5);
    ctrl.y = Math.max(from.y, to.y) + 1.5;
    this.flight = { from: from.clone(), ctrl, to: to.clone(), t: 0, duration: from.distanceTo(to) / FLY_SPEED };
    this.group.position.copy(from);
  }

  update(dt: number, time: number) {
    if (this.state === 'away') return;
    const [wl, wr] = this.wings;
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.duration);
      const t = smooth(f.t);
      const u = 1 - t;
      const prev = this.group.position.clone();
      // Quadratic bezier from, ctrl, to.
      this.group.position.set(
        u * u * f.from.x + 2 * u * t * f.ctrl.x + t * t * f.to.x,
        u * u * f.from.y + 2 * u * t * f.ctrl.y + t * t * f.to.y,
        u * u * f.from.z + 2 * u * t * f.ctrl.z + t * t * f.to.z,
      );
      const dx = this.group.position.x - prev.x;
      const dz = this.group.position.z - prev.z;
      if (Math.hypot(dx, dz) > 1e-4) this.yaw = Math.atan2(dx, dz);
      // Quick wingbeats, slowing into a glide as it lands.
      const flap = (Math.sin(time * 28) * 0.5 + 0.5) * (f.t > 0.85 ? 0.6 : 1.2) + 0.3;
      wl.rotation.z = -flap;
      wr.rotation.z = flap;
      this.body.rotation.x = 0.15;
      if (f.t >= 1) this.land();
    } else if (this.state === 'fetching') {
      // Out of sight, finding something.
      this.wait -= dt;
      if (this.wait <= 0 && this.perch) {
        const to = new THREE.Vector3(this.perch.x, this.perch.y, this.perch.z);
        this.flyTo(this.skyPoint(to), to);
        this.group.visible = true;
        this.state = 'returning';
      }
    } else {
      // On the perch: wings folded, the odd hop and turn, pecking, tail flicks.
      wl.rotation.z = 0;
      wr.rotation.z = 0;
      if (time > this.hopAt) {
        this.hopAt = time + 1.2 + Math.random() * 2.5;
        if (Math.random() < 0.5) {
          this.hop = 1;
          this.yaw += (Math.random() - 0.5) * 2;
        } else this.peck = 1;
      }
      this.hop = Math.max(0, this.hop - dt * 4);
      this.peck = Math.max(0, this.peck - dt * 3);
      this.body.position.y = Math.sin(this.hop * Math.PI) * 0.08;
      this.body.rotation.x = Math.sin(this.peck * Math.PI) * 0.6;
      this.tail.rotation.x = Math.sin(time * 9) * 0.12;
      if (this.state === 'lingering') {
        this.wait -= dt;
        if (this.wait <= 0) this.leave();
      }
    }
    this.group.rotation.y = this.yaw;
  }

  private land() {
    this.flight = null;
    this.body.rotation.x = 0;
    this.body.position.y = 0;
    switch (this.state) {
      case 'arriving':
        this.state = 'perched';
        break;
      case 'fetching':
        this.group.visible = false;
        this.wait = FETCH_AWAY;
        break;
      case 'returning': {
        this.state = 'lingering';
        this.wait = LINGER;
        const cb = this.onReturn;
        this.onReturn = null;
        cb?.();
        break;
      }
      case 'leaving':
        this.state = 'away';
        this.group.visible = false;
        this.perch = null;
        break;
    }
  }
}
