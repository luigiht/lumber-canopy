import * as THREE from 'three';
import { GREENHOUSE, GREENHOUSE_BENCH_TOP, GREENHOUSE_POTS, GREENHOUSE_RECT, type GreenhouseStageId } from '@/config/greenhouse';
import { GREENHOUSE_MODEL as GM, greenhouse as buildGreenhouseModels, type GreenhouseZone } from '@/voxel/models/greenhouse';
import { plantVariant, pottedPlant } from '@/voxel/models/stations';
import { meshModel, PROP_VOXEL } from '@/voxel/greedyMesh';
import { PALETTE as P } from '@/voxel/palette';
import { Surf, surfaceClass } from '@/voxel/surfaces';
import { toonMaterial } from '@/engine/toon';
import { SEASON_UNIFORMS } from '@/engine/seasonLook';
import type { GrowthStage, SpeciesId } from '@/game/plants';
import { StagedBuild, meshTight } from './staged';

const V = PROP_VOXEL;
/** Surface kind that opts out of the season look: nothing under the glass gets snow, rain or autumn colours. */
const NO_SEASON = () => -1;
const GLASS = () => Surf.Glass;

/** Outward direction of each wall, for hiding the ones between the camera and the player. */
const WALL_NORMAL: Partial<Record<GreenhouseZone, [number, number]>> = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
};

const STAGE_INDEX = Object.fromEntries(GREENHOUSE.stages.map((s, i) => [s.id, i])) as Record<GreenhouseStageId, number>;

export interface GreenhouseLook {
  /** 0 by day, 1 at night. */
  night: number;
  /** Snow lying on the ground and roofs, 0..1. */
  snow: number;
  /** The player is inside: hide the roof and the walls facing the camera. */
  cutaway: boolean;
  /** Camera yaw, for which walls those are. */
  yaw: number;
  /** In-game days since it was finished (the copper weathers). */
  age: number;
}

/**
 * The greenhouse beside the garden field. It rises in stages like the cabin (see StagedBuild). Once
 * finished, pots grow on its benches, the copper frame slowly weathers to green, the glass frosts
 * over in winter and runs with rain (the season shader's window panes), snow lies on the roof, and a
 * lamp inside glows through the glass at night. While the player is inside, the roof and the walls
 * facing the camera are hidden.
 */
export class Greenhouse extends StagedBuild {
  /** Everything clickable: each mesh has `userData.greenhouse`. */
  readonly pickables: THREE.Object3D[] = [];
  /** The day it was finished, or null (set from the game state; drives the copper's weathering). */
  builtDay: number | null = null;
  private readonly zoned: { mesh: THREE.Mesh; zone: GreenhouseZone }[] = [];
  private readonly stakes: THREE.Mesh[] = [];
  private readonly copper: THREE.MeshToonMaterial[] = [];
  private readonly glass: THREE.MeshToonMaterial[] = [];
  private readonly snow: THREE.Mesh | null = null;
  private readonly lamp: THREE.PointLight;
  private readonly pots: THREE.Mesh[] = [];
  private readonly geoCache = new Map<string, THREE.BufferGeometry>();
  private potKey = '';
  private readonly bright = new THREE.Color(P.copper);
  private readonly patina = new THREE.Color(0x5c8a76);
  private readonly glow = new THREE.Color(0xffb866);
  private readonly dark = new THREE.Color(0x000000);

  /** `potMaterial`: the shared scenery material, for the pots on the benches. */
  constructor(groundY: number, potMaterial: THREE.Material) {
    super();
    this.group.position.set(GREENHOUSE.x, groundY, GREENHOUSE.z);
    const parts = buildGreenhouseModels();
    for (const cfg of GREENHOUSE.stages) {
      const stage = this.addStage(cfg);
      for (const part of parts.filter((p) => p.stage === cfg.id)) {
        if (part.mat === 'snow') continue;
        const geo = meshTight(part.model, part.mat === 'glass' ? GLASS : part.mat === 'inner' ? NO_SEASON : part.mat === 'solid' ? surfaceClass : undefined);
        if (!geo) continue;
        const material =
          part.mat === 'glass'
            ? toonMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.4, depthWrite: false }, {})
            : toonMaterial({ side: THREE.DoubleSide }, {});
        if (part.mat === 'glass') this.glass.push(material);
        if (part.mat === 'copper') this.copper.push(material);
        const mesh = this.addStageMesh(stage, geo, material);
        mesh.castShadow = part.mat !== 'glass';
        mesh.name = `greenhouse-${cfg.id}-${part.zone}-${part.mat}`;
        mesh.userData.greenhouse = true;
        // Glass draws after the things inside it.
        if (part.mat === 'glass') mesh.renderOrder = 1;
        this.pickables.push(mesh);
        if (cfg.id === 'clear') this.stakes.push(mesh);
        else this.zoned.push({ mesh, zone: part.zone });
      }
    }

    // Snow on the roof: its own mesh, faded in and out with the weather (not part of any stage).
    const cap = parts.find((p) => p.mat === 'snow');
    const capGeo = cap && meshTight(cap.model);
    if (capGeo) {
      this.snow = new THREE.Mesh(capGeo.geo, toonMaterial({ transparent: true, opacity: 0 }));
      this.snow.visible = false;
      this.group.add(this.snow);
    }

    this.lamp = new THREE.PointLight(0xffb45a, 0, 6, 1.6);
    this.lamp.position.set(0, GM.lampY * V, 0);
    this.group.add(this.lamp);

    for (const [ox, oz] of GREENHOUSE_POTS) {
      const m = new THREE.Mesh(undefined, potMaterial);
      m.position.set(ox, GREENHOUSE_BENCH_TOP, oz);
      m.scale.setScalar(0.85);
      m.castShadow = true;
      m.visible = false;
      m.userData.greenhouse = true;
      this.pots.push(m);
      this.pickables.push(m);
      this.group.add(m);
    }
  }

  /** The stakes and string come down once the footing is laid. */
  protected override onStageDone(index: number) {
    if (index >= STAGE_INDEX.footing) for (const m of this.stakes) m.visible = false;
  }

  private built(stage: GreenhouseStageId) {
    return this.phase === 'done' || this.stageIndex > STAGE_INDEX[stage];
  }

  /**
   * What's solid once it's finished, as ground rectangles: the walls either side of the doorway, the
   * benches along the long walls, the shelves at the west end and the open door leaves. The aisle
   * between the benches, and the doorway, stay open.
   */
  solids() {
    const { minX, maxX, minZ, maxZ } = GREENHOUSE_RECT;
    const bench = GM.benchDepth * V;
    const doorFrom = minZ + GM.doorFrom * V;
    const doorTo = minZ + GM.doorTo * V;
    return [
      { minX, maxX, minZ, maxZ: minZ + bench },
      { minX, maxX, minZ: maxZ - bench, maxZ },
      { minX, maxX: minX + GM.shelfDepth * V, minZ, maxZ },
      { minX: maxX - GM.wall * V, maxX, minZ, maxZ: doorFrom + V },
      { minX: maxX - GM.wall * V, maxX, minZ: doorTo - V, maxZ },
      { minX: maxX, maxX: maxX + GM.doorLeaf * V, minZ: doorFrom, maxZ: doorFrom + V },
      { minX: maxX, maxX: maxX + GM.doorLeaf * V, minZ: doorTo - V, maxZ: doorTo },
    ];
  }

  /** Whether a ground point is inside the building. */
  contains(x: number, z: number) {
    const r = GREENHOUSE_RECT;
    return x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;
  }

  /** Pots growing on the benches (shown once it's finished). */
  setPots(pots: { id: number; species: SpeciesId; stage: GrowthStage }[]) {
    const key = `${this.phase === 'done'}|${pots.map((p) => `${p.id}${p.species}${p.stage}`).join(',')}`;
    if (key === this.potKey) return;
    this.potKey = key;
    this.pots.forEach((m, i) => {
      const p = this.phase === 'done' ? pots[i] : undefined;
      m.visible = !!p;
      if (!p) return;
      const look = plantVariant(p.id, p.species);
      const k = `${p.species}:${p.stage}:${look}`;
      let geo = this.geoCache.get(k);
      if (!geo) {
        geo = meshModel(pottedPlant(p.species, p.stage, 'terracotta', look), undefined, NO_SEASON);
        this.geoCache.set(k, geo);
      }
      m.geometry = geo;
    });
  }

  /** `working`: the player is on site, so work moves forward at `speed` (hammer level). */
  update(dt: number, working: boolean, speed: number, look: GreenhouseLook) {
    this.advance(dt, working, speed);
    const done = this.phase === 'done';

    // While the player is inside, the roof and the walls between them and the camera are hidden.
    if (done) {
      const cx = Math.sin(look.yaw);
      const cz = Math.cos(look.yaw);
      for (const { mesh, zone } of this.zoned) {
        const n = WALL_NORMAL[zone];
        mesh.visible = !(look.cutaway && (zone === 'roof' || (n !== undefined && n[0] * cx + n[1] * cz >= 0.2)));
      }
    }

    // Copper weathers from bright to green over the first weeks.
    const weathered = done ? Math.max(0, Math.min(1, look.age / GREENHOUSE.patinaDays)) : 0;
    const k = weathered * weathered * (3 - 2 * weathered);
    const tint = (a: number, b: number) => 1 + (b / a - 1) * k;
    for (const m of this.copper) m.color.setRGB(tint(this.bright.r, this.patina.r), tint(this.bright.g, this.patina.g), tint(this.bright.b, this.patina.b));

    // Glass: a little more opaque when it's frosted over, and lit warm from inside at night.
    const frost = SEASON_UNIFORMS.uFrost.value;
    const lit = done ? look.night : 0;
    for (const m of this.glass) {
      m.opacity = 0.36 + 0.26 * frost + 0.12 * lit;
      m.emissive.copy(this.dark).lerp(this.glow, lit * 0.55);
    }
    this.lamp.intensity = lit * 5;

    if (this.snow) {
      const amount = this.built('glazing') && !(done && look.cutaway) ? Math.max(0, Math.min(1, (look.snow - 0.08) / 0.3)) : 0;
      this.snow.visible = amount > 0.01;
      (this.snow.material as THREE.Material).opacity = amount;
    }
  }
}
