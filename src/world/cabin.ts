import * as THREE from 'three';
import { CABIN, type StageId } from '@/config/cabin';
import { cabin as buildCabinModels } from '@/voxel/models/cabin';
import { PROP_VOXEL } from '@/voxel/greedyMesh';
import type { VoxelModel } from '@/voxel/VoxelModel';
import { toonMaterial } from '@/engine/toon';
import { StagedBuild, meshTight, type BuildPhase } from './staged';

const V = PROP_VOXEL;

export type CabinPhase = BuildPhase;

/**
 * The starter cabin. Starts as a staked-out plot, then rises stage by stage (see StagedBuild) while
 * the lumberjack works. When finished the
 * windows and lanterns glow at night, a porch light warms the front, small stake lanterns light the
 * ground around the cabin, and the chimney smokes.
 */
export class Cabin extends StagedBuild {
  /** World-space footprint of everything at ground level, for blocking the lumberjack's routes. */
  readonly footprint: { minX: number; maxX: number; minZ: number; maxZ: number };
  readonly center: THREE.Vector3;
  private readonly plot: THREE.Mesh;
  private readonly glowMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly porchLight: THREE.PointLight;
  /** Small warm pools of light from the stake lanterns around the cabin, on at night. */
  private readonly lanternLights: THREE.PointLight[] = [];
  private readonly smoke: Smoke;
  private readonly dayGlass = new THREE.Color(0x4a6278);
  private readonly nightGlass = new THREE.Color(0xffc062);
  /** Autumn and winter: a deeper, warmer glow. */
  private readonly cozyGlass = new THREE.Color(0xff9c45);
  private readonly glass = new THREE.Color();

  constructor(groundY: number) {
    super();
    const parts = buildCabinModels();
    this.group.position.set(CABIN.x, groundY, CABIN.z);
    this.center = this.group.position.clone();

    let fp = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const cfg of CABIN.stages) {
      const stage = this.addStage(cfg);
      const add = (model: VoxelModel | undefined, glow: boolean) => {
        if (!model) return;
        const m = meshTight(model);
        if (!m) return;
        const material = glow
          ? new THREE.MeshBasicMaterial({ color: this.dayGlass.clone() })
          : toonMaterial({ side: THREE.DoubleSide }, {});
        if (glow) this.glowMaterials.push(material as THREE.MeshBasicMaterial);
        const mesh = this.addStageMesh(stage, m, material);
        mesh.castShadow = !glow;
        mesh.name = `cabin-${cfg.id}${glow ? '-glass' : ''}`;
        if (!glow && m.minY < 0.5) {
          const bb = m.geo.boundingBox!;
          fp = {
            minX: Math.min(fp.minX, bb.min.x),
            maxX: Math.max(fp.maxX, bb.max.x),
            minZ: Math.min(fp.minZ, bb.min.z),
            maxZ: Math.max(fp.maxZ, bb.max.z),
          };
        }
      };
      add(parts.solid[cfg.id as StageId], false);
      add(parts.glow[cfg.id as StageId], true);
    }
    this.footprint = {
      minX: fp.minX + CABIN.x,
      maxX: fp.maxX + CABIN.x,
      minZ: fp.minZ + CABIN.z,
      maxZ: fp.maxZ + CABIN.z,
    };

    const plot = meshTight(parts.plot)!;
    this.plot = new THREE.Mesh(plot.geo, toonMaterial({}, {}));
    this.plot.castShadow = true;
    this.group.add(this.plot);

    this.porchLight = new THREE.PointLight(0xffa64d, 0, 7, 1.5);
    this.porchLight.position.set(parts.door.x * V, parts.door.y * V + 1.1, parts.door.z * V + 0.3);
    this.group.add(this.porchLight);
    for (const l of parts.lanterns) {
      const light = new THREE.PointLight(0xffb45a, 0, 2.6, 1.8);
      light.position.set(l.x * V, l.y * V + 0.05, l.z * V);
      this.lanternLights.push(light);
      this.group.add(light);
    }

    this.smoke = new Smoke(new THREE.Vector3(parts.chimneyTop.x * V, parts.chimneyTop.y * V, parts.chimneyTop.z * V));
    this.group.add(this.smoke.mesh);
  }

  protected override onStart() {
    this.plot.visible = false;
  }

  /**
   * `working`: the player is on site, so work moves forward at `speed` (hammer level).
   * `cozy` (0..1, from the season): warmer windows that glow a little even by day, and thicker smoke.
   */
  update(dt: number, time: number, nightFactor: number, working: boolean, speed = 1, cozy = 0) {
    this.advance(dt, working, speed);

    const glow = this.phase === 'done' ? Math.max(nightFactor, cozy * 0.22) : nightFactor;
    this.glass.copy(this.nightGlass).lerp(this.cozyGlass, cozy * 0.6);
    for (const m of this.glowMaterials) m.color.copy(this.dayGlass).lerp(this.glass, glow);
    this.porchLight.intensity = this.phase === 'done' ? nightFactor * 6 : 0;
    for (const l of this.lanternLights) l.intensity = this.phase === 'done' ? nightFactor * 2.2 : 0;
    this.smoke.update(dt, time, this.phase === 'done', nightFactor, cozy);
  }
}

/** Voxel smoke puffs drifting up from the chimney once the cabin is finished. */
class Smoke {
  readonly mesh: THREE.InstancedMesh;
  private readonly count = 28;
  private readonly age: Float32Array;
  private readonly seed: Float32Array;
  private readonly alpha: THREE.InstancedBufferAttribute;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  /** The smoke was on last update (it starts afresh, puff by puff, each time it comes on). */
  private lit = false;

  constructor(private readonly origin: THREE.Vector3) {
    this.material = new THREE.MeshBasicMaterial({ color: 0xd9d6d0, transparent: true, depthWrite: false });
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vAlpha;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = aAlpha;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vAlpha;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vAlpha;');
    };
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(this.count), 1);
    geo.setAttribute('aAlpha', this.alpha);
    this.mesh = new THREE.InstancedMesh(geo, this.material, this.count);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.age = new Float32Array(this.count);
    this.seed = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      this.age[i] = i / this.count;
      this.seed[i] = Math.random();
    }
  }

  /** `thick` (0..1): a fuller, denser plume when the fire's kept going in the cold months. */
  update(dt: number, time: number, on: boolean, nightFactor: number, thick = 0) {
    this.mesh.visible = on;
    if (!on) {
      this.lit = false;
      return;
    }
    // The fire's just been lit: the puffs leave the chimney one after another, so the plume rises
    // instead of appearing all at once. (A negative age is a puff still waiting its turn.)
    if (!this.lit) {
      this.lit = true;
      for (let i = 0; i < this.count; i++) this.age[i] = -i / this.count;
    }
    this.material.color.setHex(0xd9d6d0).lerp(new THREE.Color(0x6d7389), nightFactor * 0.6);
    const life = 6;
    for (let i = 0; i < this.count; i++) {
      this.age[i] += dt / life;
      if (this.age[i] >= 1) {
        this.age[i] -= 1;
        this.seed[i] = Math.random();
      }
      if (this.age[i] < 0) {
        this.alpha.setX(i, 0);
        continue;
      }
      const a = this.age[i];
      const drift = Math.sin(time * 0.4 + this.seed[i] * 6) * 0.15;
      // Snap to the 1/16 grid so puffs read as voxels.
      const snap = (v: number) => Math.round(v * 16) / 16;
      this.p.set(
        snap(this.origin.x + a * 1.4 + drift),
        snap(this.origin.y + a * 3.2),
        snap(this.origin.z + (this.seed[i] - 0.5) * 0.3 - a * 0.4),
      );
      const size = snap((0.18 + a * 0.45 + this.seed[i] * 0.08) * (1 + thick * 0.45));
      this.s.set(size, size, size);
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
      this.alpha.setX(i, Math.min(1, a * 6) * (1 - a) * (0.75 + thick * 0.2));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.alpha.needsUpdate = true;
  }
}
