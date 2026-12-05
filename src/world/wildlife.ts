import * as THREE from 'three';
import { meshModel, PROP_VOXEL } from '@/voxel/greedyMesh';
import { deer, duck, fox, heron } from '@/voxel/models/wildlife';
import { WILDLIFE_DEFS, WILDLIFE_IDS, type WildlifeId } from '@/config/wildlife';
import type { Terrain } from './terrain';

const V = PROP_VOXEL;
/** Tiles per second: flying in and out, and walking in from the forest. */
const FLY_SPEED = 4.5;
const WALK_SPEED = 1.5;
const STRIDE = 0.45;
/** Seconds spent eating a seed, and lingering after, before it leaves. */
const EAT = 2.4;
const LINGER = 1.2;

const smooth = (t: number) => t * t * (3 - 2 * t);
const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Eases a value towards a target at a rate (per second), frame-rate independent. */
const ease = (v: number, target: number, rate: number, dt: number) => v + (target - v) * (1 - Math.exp(-dt * rate));

/** A visitor's spot in the world, resolved from config (see Engine.createWildlife). */
export interface WildPlace {
  x: number;
  y: number;
  z: number;
  /** Where the player stands to feed it. */
  stand: [number, number];
  /** Where it walks in from and back out to (walkers only). */
  from?: [number, number];
  /** Which way it faces once there. */
  yaw: number;
}

type Mode = 'move' | 'idle' | 'eat';

/** A visitor's model and how it moves its parts. */
interface Rig {
  root: THREE.Group;
  meshes: THREE.Mesh[];
  /** Where its marker floats, above its feet. */
  height: number;
  /** `stride`: distance moved this frame; `flying` shows the wings. */
  animate(mode: Mode, dt: number, time: number, stride: number, flying: boolean): void;
}

/** Builds pivots for a rig's parts: each part's mesh hangs from a group at the joint. */
function partMaker(material: THREE.Material, meshes: THREE.Mesh[]) {
  return (parent: THREE.Object3D, geo: THREE.BufferGeometry, px: number, py: number, pz: number) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.userData.wildlife = true;
    meshes.push(mesh);
    const pivot = new THREE.Group();
    pivot.position.set(px * V, py * V, pz * V);
    pivot.add(mesh);
    parent.add(pivot);
    return pivot;
  };
}

/** Swings four legs by distance walked (front pair first, as the otter does). */
function swingLegs(legs: THREE.Object3D[], phase: number, amount: number) {
  const s = Math.sin(phase);
  legs.forEach((leg, i) => (leg.rotation.x = (i % 2 === 0 ? s : -s) * (i < 2 ? 1 : -1) * amount));
}

/** Two mallards, a drake and a hen, drifting and dabbling side by side. */
function duckRig(material: THREE.Material): Rig {
  const meshes: THREE.Mesh[] = [];
  const part = partMaker(material, meshes);
  const root = new THREE.Group();
  const birds = [true, false].map((drake, i) => {
    const p = duck(drake);
    const holder = new THREE.Group();
    const home: [number, number] = i === 0 ? [0.22, 0.28] : [-0.24, -0.3];
    holder.position.set(home[0], 0, home[1]);
    holder.scale.setScalar(1.25);
    root.add(holder);
    // Sits low in the water: the body's pivot is its bottom, a little under the surface.
    const body = part(holder, meshModel(p.body), 0, -1.5, 0);
    const head = part(body, meshModel(p.head), 0, 3.5, 3.5);
    const wings = [part(body, meshModel(p.wingL), -3, 3, 0), part(body, meshModel(p.wingR), 3, 3, 0)];
    return { holder, home, body, head, wings, seed: i * 2.3, dabble: 0, nextDabble: 2 + i * 3 };
  });
  return {
    root,
    meshes,
    height: 0.55,
    animate(mode, dt, time, _stride, flying) {
      for (const d of birds) {
        d.wings.forEach((w) => (w.visible = flying));
        if (flying) {
          const flap = Math.sin(time * 18 + d.seed) * 0.8 + 0.15;
          d.wings[0].rotation.z = -flap;
          d.wings[1].rotation.z = flap;
          d.body.rotation.x = 0;
          d.body.position.y = 0;
          continue;
        }
        // Tail up, head under: a dabble now and then, and one after another while eating.
        if (time > d.nextDabble || mode === 'eat') {
          if (d.dabble <= 0) d.dabble = 1.1;
          d.nextDabble = time + 3 + Math.random() * 5;
        }
        d.dabble = Math.max(0, d.dabble - dt);
        const tip = d.dabble > 0 ? Math.sin((1 - d.dabble / 1.1) * Math.PI) : 0;
        d.body.rotation.x = tip * 1.15;
        d.head.rotation.x = tip * 0.5;
        d.body.position.y = Math.sin(time * 2.1 + d.seed) * 0.012 - 1.5 * V;
        // Drift a little about the spot, turning as they go.
        d.holder.position.x = d.home[0] + Math.sin(time * 0.35 + d.seed) * 0.12;
        d.holder.position.z = d.home[1] + Math.cos(time * 0.28 + d.seed) * 0.25;
        d.holder.rotation.y = Math.sin(time * 0.3 + d.seed) * 0.7;
      }
    },
  };
}

/** The heron: stands stock still, the odd slow look about, and a sudden strike into the water. */
function heronRig(material: THREE.Material): Rig {
  const meshes: THREE.Mesh[] = [];
  const part = partMaker(material, meshes);
  const p = heron();
  const root = new THREE.Group();
  const holder = new THREE.Group();
  holder.scale.setScalar(1.25);
  root.add(holder);
  const legGeo = meshModel(p.leg);
  const legs = [part(holder, legGeo, -1, 13, 0), part(holder, legGeo, 1, 13, 0)];
  const body = part(holder, meshModel(p.body), 0, 12, 0);
  const neck = part(body, meshModel(p.neck), 0, 4, 4.5);
  const wings = [part(body, meshModel(p.wingL), -2.5, 4.5, 0), part(body, meshModel(p.wingR), 2.5, 4.5, 0)];
  let strike = 0;
  let nextStrike = 3;
  let look = 0;
  return {
    root,
    meshes,
    height: 1.75,
    animate(mode, dt, time, stride, flying) {
      wings.forEach((w) => (w.visible = flying));
      if (flying) {
        const flap = Math.sin(time * 7) * 0.6 + 0.15;
        wings[0].rotation.z = -flap;
        wings[1].rotation.z = flap;
        // Legs trail behind, neck tucked back.
        legs.forEach((l) => (l.rotation.x = ease(l.rotation.x, 1.3, 6, dt)));
        neck.rotation.x = ease(neck.rotation.x, -0.5, 6, dt);
        return;
      }
      legs.forEach((l) => (l.rotation.x = ease(l.rotation.x, 0, 8, dt)));
      if (stride > 0) swingLegs(legs, time * 6, 0.3);
      if (time > nextStrike || (mode === 'eat' && strike <= 0)) {
        strike = 0.8;
        nextStrike = time + 4 + Math.random() * 5;
        look = (Math.random() - 0.5) * 1.2;
      }
      strike = Math.max(0, strike - dt);
      const s = strike > 0 ? Math.sin((1 - strike / 0.8) * Math.PI) : 0;
      neck.rotation.x = ease(neck.rotation.x, s * 1.5 + Math.sin(time * 0.6) * 0.04, 18, dt);
      neck.rotation.y = ease(neck.rotation.y, strike > 0 ? 0 : look, 1.5, dt);
    },
  };
}

/** The fox: trots in, sits watching with its head turning, tail sweeping; nose down to eat. */
function foxRig(material: THREE.Material): Rig {
  const meshes: THREE.Mesh[] = [];
  const part = partMaker(material, meshes);
  const p = fox();
  const root = new THREE.Group();
  const holder = new THREE.Group();
  holder.scale.setScalar(1.3);
  root.add(holder);
  const legGeo = meshModel(p.leg);
  const legs = [[-1, 3.5], [1, 3.5], [-1, -3.5], [1, -3.5]].map(([x, z]) => part(holder, legGeo, x, 5, z));
  const body = part(holder, meshModel(p.body), 0, 5, 0);
  const head = part(body, meshModel(p.head), 0, 2.5, 5.5);
  const tail = part(body, meshModel(p.tail), 0, 3, -5);
  let phase = 0;
  return {
    root,
    meshes,
    height: 1.05,
    animate(mode, dt, time, stride) {
      phase += (stride / STRIDE) * Math.PI * 2;
      const walking = stride > 0;
      swingLegs(legs, phase, walking ? 0.7 : 0);
      tail.rotation.x = -0.35;
      tail.rotation.y = Math.sin(time * (walking ? 8 : 1.4)) * (walking ? 0.2 : 0.35);
      const lookAbout = Math.sin(time * 0.5) * 0.7 * Math.max(0, Math.sin(time * 0.23));
      head.rotation.y = ease(head.rotation.y, mode === 'idle' ? lookAbout : 0, 4, dt);
      head.rotation.x = ease(head.rotation.x, mode === 'eat' ? 0.9 + Math.sin(time * 14) * 0.1 : 0, 8, dt);
      body.position.y = 5 * V + (walking ? Math.abs(Math.cos(phase)) * 0.02 : Math.sin(time * 2.4) * 0.004);
    },
  };
}

/** The deer: walks in from the trees, grazes with the odd look up, and nibbles the seed. */
function deerRig(material: THREE.Material): Rig {
  const meshes: THREE.Mesh[] = [];
  const part = partMaker(material, meshes);
  const p = deer();
  const root = new THREE.Group();
  const holder = new THREE.Group();
  holder.scale.setScalar(1.2);
  root.add(holder);
  const legGeo = meshModel(p.leg);
  const legs = [[-1.5, 4.5], [1.5, 4.5], [-1.5, -4.5], [1.5, -4.5]].map(([x, z]) => part(holder, legGeo, x, 9, z));
  const body = part(holder, meshModel(p.body), 0, 8, 0);
  const neck = part(body, meshModel(p.neck), 0, 3, 5);
  let phase = 0;
  let graze = false;
  let switchAt = 0;
  return {
    root,
    meshes,
    height: 1.7,
    animate(mode, dt, time, stride) {
      phase += (stride / STRIDE) * Math.PI * 2;
      const walking = stride > 0;
      swingLegs(legs, phase, walking ? 0.55 : 0);
      if (time > switchAt) {
        graze = !graze;
        switchAt = time + (graze ? 3 + Math.random() * 4 : 2 + Math.random() * 2);
      }
      const down = mode === 'eat' || (mode === 'idle' && graze);
      const target = walking ? 0.35 : down ? 2.0 + Math.sin(time * 9) * 0.05 : 0.2;
      neck.rotation.x = ease(neck.rotation.x, target, 3, dt);
      body.position.y = 8 * V + (walking ? Math.abs(Math.cos(phase)) * 0.02 : 0);
    },
  };
}

const RIGS: Record<WildlifeId, (m: THREE.Material) => Rig> = { ducks: duckRig, heron: heronRig, fox: foxRig, deer: deerRig };

type VisitorState = 'away' | 'arriving' | 'here' | 'eating' | 'lingering' | 'leaving';

interface Trip {
  from: THREE.Vector3;
  ctrl: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  duration: number;
}

/**
 * One kind of visitor. Birds fly in along a curve from high up and away; walkers come in from
 * past the edge of the clearing, following the ground. The game decides when (see game/actions.ts).
 */
class Visitor {
  readonly group = new THREE.Group();
  state: VisitorState = 'away';
  place: WildPlace | null = null;
  private trip: Trip | null = null;
  private wait = 0;
  private onFed: (() => void) | null = null;
  private yaw = 0;
  private readonly rig: Rig;
  private readonly flies: boolean;

  constructor(
    readonly id: WildlifeId,
    material: THREE.Material,
    private readonly terrain: Terrain,
  ) {
    this.rig = RIGS[id](material);
    this.flies = WILDLIFE_DEFS[id].move === 'fly';
    this.group.add(this.rig.root);
    this.group.name = id;
    this.group.visible = false;
  }

  get pickables(): THREE.Object3D[] {
    return this.state === 'here' ? this.rig.meshes : [];
  }

  get markerHeight() {
    return this.rig.height;
  }

  arrive(place: WildPlace) {
    if (this.state !== 'away') return false;
    this.place = place;
    const to = new THREE.Vector3(place.x, place.y, place.z);
    this.travel(this.flies ? this.skyPoint(to) : this.ground(place.from ?? [place.x, place.z]), to);
    this.state = 'arriving';
    this.group.visible = true;
    return true;
  }

  leave() {
    if (this.state === 'away' || this.state === 'leaving' || !this.place) return;
    const from = this.group.position.clone();
    this.travel(from, this.flies ? this.skyPoint(from) : this.ground(this.place.from ?? [from.x, from.z]));
    this.state = 'leaving';
  }

  feed(onFed: () => void) {
    if (this.state !== 'here') return false;
    this.state = 'eating';
    this.wait = EAT;
    this.onFed = onFed;
    return true;
  }

  private ground([x, z]: [number, number]) {
    return new THREE.Vector3(x, this.terrain.heightAt(x, z), z);
  }

  /** High up and far off, away from the camera's side, to fly to or from. */
  private skyPoint(near: THREE.Vector3) {
    const a = -Math.PI * 0.75 + (Math.random() - 0.5) * 1.6;
    return new THREE.Vector3(near.x + Math.cos(a) * 14, near.y + 9, near.z + Math.sin(a) * 14);
  }

  private travel(from: THREE.Vector3, to: THREE.Vector3) {
    const ctrl = from.clone().lerp(to, 0.5);
    if (this.flies) ctrl.y = Math.max(from.y, to.y) + 1.5;
    const speed = this.flies ? FLY_SPEED : WALK_SPEED;
    this.trip = { from: from.clone(), ctrl, to: to.clone(), t: 0, duration: Math.max(0.1, from.distanceTo(to) / speed) };
    this.group.position.copy(from);
  }

  update(dt: number, time: number) {
    if (this.state === 'away') return;
    let stride = 0;
    if (this.trip) {
      const f = this.trip;
      f.t = Math.min(1, f.t + dt / f.duration);
      // Birds ease in and out of the flight; walkers keep an even pace.
      const t = this.flies ? smooth(f.t) : f.t;
      const u = 1 - t;
      const prev = this.group.position.clone();
      const x = u * u * f.from.x + 2 * u * t * f.ctrl.x + t * t * f.to.x;
      const z = u * u * f.from.z + 2 * u * t * f.ctrl.z + t * t * f.to.z;
      const y = this.flies ? u * u * f.from.y + 2 * u * t * f.ctrl.y + t * t * f.to.y : this.terrain.heightAt(x, z);
      this.group.position.set(x, y, z);
      const dx = x - prev.x;
      const dz = z - prev.z;
      stride = Math.hypot(dx, dz);
      if (stride > 1e-4) this.yaw += angleDelta(this.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-dt * 10));
      if (f.t >= 1) this.arrived();
    } else if (this.place) {
      this.yaw += angleDelta(this.yaw, this.place.yaw) * (1 - Math.exp(-dt * 2.5));
      if (this.state === 'eating' || this.state === 'lingering') {
        this.wait -= dt;
        if (this.wait <= 0) {
          if (this.state === 'eating') {
            this.state = 'lingering';
            this.wait = LINGER;
            const cb = this.onFed;
            this.onFed = null;
            cb?.();
          } else this.leave();
        }
      }
    }
    const flying = this.flies && this.trip !== null;
    this.rig.animate(this.trip ? 'move' : this.state === 'eating' ? 'eat' : 'idle', dt, time, this.flies ? 0 : stride, flying);
    this.group.rotation.y = this.yaw;
  }

  private arrived() {
    this.trip = null;
    if (this.state === 'arriving') this.state = 'here';
    else if (this.state === 'leaving') {
      this.state = 'away';
      this.group.visible = false;
      this.place = null;
    }
  }
}

/**
 * The season's visitors: one of each kind, built once, and at most one about at a time. Its spots
 * come resolved from config by the engine (only places the player can walk up to).
 */
export class Wildlife {
  readonly group = new THREE.Group();
  private readonly visitors: Record<WildlifeId, Visitor>;
  private current: Visitor | null = null;

  constructor(
    material: THREE.Material,
    terrain: Terrain,
    private readonly places: Record<WildlifeId, WildPlace[]>,
  ) {
    this.visitors = Object.fromEntries(WILDLIFE_IDS.map((id) => [id, new Visitor(id, material, terrain)])) as Record<WildlifeId, Visitor>;
    for (const v of Object.values(this.visitors)) this.group.add(v.group);
    this.group.name = 'wildlife';
  }

  /** Brings this kind in to one of its spots. False if a visitor is still about or it has nowhere to go. */
  arrive(id: WildlifeId) {
    if (this.current && this.current.state !== 'away') return false;
    const places = this.places[id];
    if (!places.length) return false;
    const v = this.visitors[id];
    if (!v.arrive(places[Math.floor(Math.random() * places.length)])) return false;
    this.current = v;
    return true;
  }

  leave() {
    this.current?.leave();
  }

  /** Fed: it eats, `onFed` fires, and it leaves on its own. */
  feed(onFed: () => void) {
    return this.current?.feed(onFed) ?? false;
  }

  /** The visitor waiting to be fed, if any. */
  get waiting() {
    return this.current?.state === 'here' ? this.current : null;
  }

  get pickables() {
    return this.current?.pickables ?? [];
  }

  update(dt: number, time: number) {
    for (const v of Object.values(this.visitors)) v.update(dt, time);
  }
}

