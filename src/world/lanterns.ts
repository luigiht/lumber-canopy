import * as THREE from 'three';
import { meshModel } from '@/voxel/greedyMesh';
import { lantern } from '@/voxel/models/ground';

export interface LanternSpot {
  x: number;
  /** Ground (or pillar top) height under the lantern. */
  y: number;
  z: number;
  kind: 'stake' | 'pillar';
  /** Also casts a small pool of warm light at night (kept to a few, for speed). */
  light?: boolean;
}

const V = 1 / 16;

/**
 * Small lanterns out in the world (bridge pillars, benches, the garden field). Their glass glows at
 * night like the cabin's windows, and some cast a little warm light on the ground around them.
 */
export class Lanterns {
  readonly group = new THREE.Group();
  private readonly glass = new THREE.MeshBasicMaterial({ color: 0x4a6278 });
  private readonly lights: THREE.PointLight[] = [];
  private readonly day = new THREE.Color(0x4a6278);
  private readonly night = new THREE.Color(0xffc062);

  constructor(material: THREE.Material, spots: LanternSpot[]) {
    this.group.name = 'lanterns';
    const geos = {
      stake: lantern('stake'),
      pillar: lantern('pillar'),
    };
    const meshed = {
      stake: { body: meshModel(geos.stake.body), glass: meshModel(geos.stake.glass) },
      pillar: { body: meshModel(geos.pillar.body), glass: meshModel(geos.pillar.glass) },
    };
    for (const s of spots) {
      const body = new THREE.Mesh(meshed[s.kind].body, material);
      body.castShadow = true;
      body.receiveShadow = true;
      const glass = new THREE.Mesh(meshed[s.kind].glass, this.glass);
      for (const m of [body, glass]) {
        m.position.set(s.x, s.y, s.z);
        this.group.add(m);
      }
      if (s.light) {
        const light = new THREE.PointLight(0xffb45a, 0, 2.6, 1.8);
        const glassY = (s.kind === 'stake' ? 8 : 2) * V;
        light.position.set(s.x, s.y + glassY + 0.05, s.z);
        this.lights.push(light);
        this.group.add(light);
      }
    }
  }

  update(nightFactor: number) {
    this.glass.color.copy(this.day).lerp(this.night, nightFactor);
    for (const l of this.lights) l.intensity = nightFactor * 2.2;
  }
}
