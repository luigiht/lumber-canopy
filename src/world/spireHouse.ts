import * as THREE from 'three';
import { SPIRE_HOUSE, SPIRE_HOUSE_RECT } from '@/config/spireHouse';
import { VPU } from '@/voxel/models/spireHouse';
import { PROP_VOXEL } from '@/voxel/greedyMesh';
import { toonMaterial } from '@/engine/toon';
import { StagedBuild } from './staged';
import { geometryOf, type SpireHouseMeshes } from './spireHouseMeshes';

const V = PROP_VOXEL;
/** Tiles per model unit, in voxels (the model is laid out in the concept model's units). */
const U = VPU * V;

/**
 * The spire house on the lake's west shore (see config/spireHouse.ts). It starts as a ruin: weathered,
 * broken-off stone walls with rubble, fallen beams and weeds lying in them. Clearing the rubble sinks
 * it away, and each later stage rises layer by layer on top of the old stone, the same way the cabin
 * goes up (see StagedBuild). Once finished, its windows and the lamps by the door glow at night.
 * Its meshes are made beforehand, off the main thread (see spireHouseMeshes.ts).
 */
export class SpireHouse extends StagedBuild {
  /** Everything clickable: each mesh has `userData.spireHouse`. */
  readonly pickables: THREE.Object3D[] = [];
  private readonly debris: THREE.Mesh | null = null;
  private readonly debrisPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e3);
  private readonly debrisTop: number = 0;
  private readonly glowMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly lamps: THREE.PointLight[] = [];
  private readonly dayGlass = new THREE.Color(0x3a5568);
  private readonly nightGlass = new THREE.Color(0xffc062);

  constructor(groundY: number, m: SpireHouseMeshes) {
    super();
    this.group.position.set(SPIRE_HOUSE.x, groundY, SPIRE_HOUSE.z);
    // The model's front (+z) faces the lake (+x).
    this.group.rotation.y = Math.PI / 2;

    const add = (mesh: THREE.Mesh, name: string) => {
      mesh.name = name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.spireHouse = true;
      this.pickables.push(mesh);
      return mesh;
    };

    // The ruins: always there.
    if (m.ruin) this.group.add(add(new THREE.Mesh(geometryOf(m.ruin), toonMaterial({}, {})), 'spire-ruin'));

    // The rubble lying in them, cleared by the first stage.
    const dm = toonMaterial({}, {});
    dm.clippingPlanes = [this.debrisPlane];
    dm.clipShadows = true;
    this.debris = add(new THREE.Mesh(geometryOf(m.debris), dm), 'spire-debris');
    this.debrisTop = m.debris.maxY;
    this.group.add(this.debris);

    for (const [index, cfg] of SPIRE_HOUSE.stages.entries()) {
      const stage = this.addStage(cfg);
      for (const glow of [false, true]) {
        const arrays = glow ? m.stages[index].glow : m.stages[index].solid;
        if (!arrays) continue;
        const material = glow ? new THREE.MeshBasicMaterial({ color: this.dayGlass.clone() }) : toonMaterial({}, {});
        if (glow) this.glowMaterials.push(material as THREE.MeshBasicMaterial);
        const mesh = this.addStageMesh(stage, { geo: geometryOf(arrays), minY: arrays.minY, maxY: arrays.maxY }, material);
        add(mesh, `spire-${cfg.id}${glow ? '-glass' : ''}`);
        mesh.castShadow = !glow;
      }
    }

    for (const p of [...m.lights.lamps, m.lights.door]) {
      const light = new THREE.PointLight(0xffb45a, 0, p === m.lights.door ? 5 : 2.6, 1.8);
      light.userData.peak = p === m.lights.door ? 2.5 : 1.6;
      light.position.set(p[0] * U, p[1] * U, p[2] * U);
      this.lamps.push(light);
      this.group.add(light);
    }
  }

  /** The rubble's gone once the first stage is done. */
  protected override onStageDone(index: number) {
    if (index === 0 && this.debris) this.debris.visible = false;
  }

  /** Whether a ground point is on the plot (terrace and steps). */
  contains(x: number, z: number) {
    const r = SPIRE_HOUSE_RECT;
    return x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;
  }

  /** `working`: the player is at the front steps, so work moves forward at `speed` (hammer level). */
  update(dt: number, working: boolean, speed: number, night: number) {
    this.advance(dt, working, speed);
    // Clearing the rubble: it sinks away from the top down as the work goes on.
    if (this.debris?.visible) {
      const t = this.phase === 'building' && this.stageIndex === 0 ? this.stageT : 0;
      this.debrisPlane.constant = this.group.position.y + this.debrisTop * (1 - t) + 1e-4;
    }
    const done = this.phase === 'done';
    for (const mat of this.glowMaterials) mat.color.copy(this.dayGlass).lerp(this.nightGlass, done ? night : 0);
    // Held below the cabin's: the lamps sit close against the porch's stone, which would wash out.
    for (const l of this.lamps) l.intensity = done ? night * (l.userData.peak as number) : 0;
  }
}
