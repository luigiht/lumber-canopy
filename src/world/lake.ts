import * as THREE from 'three';
import { meshModel, PROP_VOXEL } from '@/voxel/greedyMesh';
import { canoe as canoeModel, jetty as jettyModel, marketStall } from '@/voxel/models/lake';
import { lumberjack, type LumberjackLook } from '@/voxel/models/lumberjack';
import { JETTY, LAKE, LAKE_JETTIES, MARKET_LANTERNS, MARKET_STALLS, berthOf, type JettySpec } from '@/config/lake';
import { stationById } from '@/config/stations';
import { Terrain } from './terrain';
import { FarTerrain } from './farTerrain';
import { Water } from './water';
import { Ground, Props, type PropMaterials } from './props';
import { NavGrid, type Deck } from './nav';
import { Mist } from './mist';
import { Precipitation } from './precipitation';
import { Lanterns } from './lanterns';

const V = PROP_VOXEL;

/** The stall keepers' clothes: green and blue shirts instead of the player's red check. */
const KEEPERS: LumberjackLook[] = [
  { red: 0x5f8a3f, redDark: 0x3f6a2a, black: 0x2a3a1f, beanie: 0xc2553f, beanieDark: 0x9a3f2e, hair: 0x3a2416, hairDark: 0x2a180e },
  { red: 0x3f6a8a, redDark: 0x2e4f6a, black: 0x1f2a3a, beanie: 0xd9b35a, beanieDark: 0xb8943f, hair: 0xb07a45, hairDark: 0x8a5a31 },
];

/** A jetty's deck, for the nav grid: walkable planks from the shore out over the water. */
export function jettyDeck(j: JettySpec, y: number): Deck {
  return { minX: Math.min(j.shore, j.tip), maxX: Math.max(j.shore, j.tip), minZ: j.z - JETTY.halfWidth, maxZ: j.z + JETTY.halfWidth, y };
}

/** A jetty's model, placed with its deck top at `y` and running from its shore end to its tip. */
export function jettyMesh(j: JettySpec, y: number, material: THREE.Material) {
  const length = Math.abs(j.tip - j.shore) + 0.3;
  const mesh = new THREE.Mesh(meshModel(jettyModel(length)), material);
  mesh.position.set((j.shore + j.tip) / 2, y, j.z);
  // The tip is +x in the model.
  if (j.tip < j.shore) mesh.rotation.y = Math.PI;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.stationId = j.id;
  return mesh;
}

/**
 * The lake area (see config/lake.ts): its own terrain, water, scenery, mist and rain, the jetties,
 * the market and the canoe moored where the player left it. Built the first time the player paddles
 * down from the valley, then kept; the engine shows it in place of the valley.
 */
export class LakeArea {
  readonly group = new THREE.Group();
  readonly terrain: Terrain;
  readonly water: Water;
  readonly mist: Mist;
  readonly precip: Precipitation;
  readonly lanterns: Lanterns;
  readonly props: Props;
  /** Walking: the shore, the market and the jetties. */
  readonly nav: NavGrid;
  /** Paddling: open water, clear of the banks and the jetties. */
  readonly waterNav: NavGrid;
  /** Clickable: the ground and the water, the jetties, the stalls and the moored canoe. */
  readonly pickables: THREE.Object3D[] = [];
  /** The jetty the canoe is tied up at (while the player is ashore). */
  canoeAt = LAKE_JETTIES[0].id;
  private readonly moored: THREE.Mesh;
  private readonly heights = new Map<string, number>();

  constructor(materials: PropMaterials & { voxel: THREE.Material }) {
    this.group.name = 'lake';
    this.group.visible = false;
    this.terrain = new Terrain(LAKE);
    const far = new FarTerrain(this.terrain);
    this.terrain.outsideHeight = (x, z) => far.heightAt(x, z);
    this.group.add(far.buildMesh());
    for (const m of this.terrain.buildTerrainMeshes(materials.scenery)) {
      this.group.add(m);
      this.pickables.push(m);
    }
    this.water = new Water(this.terrain, far);
    this.water.flowScale = 0.25;
    this.group.add(this.water.group);
    this.pickables.push(this.water.group);
    const props = new Props(new Ground(this.terrain, far), materials, LAKE);
    this.props = props;
    this.group.add(props.group);

    // Jetties: decks from the shore (at bank height) out over the water.
    const decks = LAKE_JETTIES.map((j) => {
      const y = Math.max(0, this.terrain.heightAt(j.shore, j.z)) + JETTY.deckY;
      this.heights.set(j.id, y);
      const mesh = jettyMesh(j, y, materials.scenery);
      this.group.add(mesh);
      this.pickables.push(mesh);
      return jettyDeck(j, y);
    });
    this.nav = NavGrid.forWorld(this.terrain, props.instances, decks);
    this.waterNav = NavGrid.forWater(this.terrain);
    for (const d of decks) this.waterNav.blockRect({ minX: d.minX - 0.15, maxX: d.maxX, minZ: d.minZ - 0.1, maxZ: d.maxZ + 0.1 });

    // The market: two stalls facing the path (-x), their keepers behind the counters, and lanterns.
    MARKET_STALLS.forEach((s, i) => {
      const y = this.nav.heightAt(s.x, s.z);
      this.heights.set(s.id, y);
      const mesh = new THREE.Mesh(meshModel(marketStall(s.awning, s.stall)), materials.scenery);
      mesh.position.set(s.x, y, s.z);
      mesh.rotation.y = -Math.PI / 2;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.stationId = s.id;
      this.group.add(mesh);
      this.pickables.push(mesh);
      this.nav.blockRect({ minX: s.x - 0.75, maxX: s.x + 0.75, minZ: s.z - 1.1, maxZ: s.z + 1.1 });
      const keeper = figure(KEEPERS[i % KEEPERS.length], materials.voxel);
      keeper.position.set(s.x + 0.35, y, s.z + (i ? -0.3 : 0.3));
      keeper.rotation.y = -Math.PI / 2;
      this.group.add(keeper);
    });
    this.lanterns = new Lanterns(
      materials.scenery,
      MARKET_LANTERNS.map(([x, z]) => ({ x, z, y: this.nav.heightAt(x, z), kind: 'stake' as const, light: true })),
    );
    this.group.add(this.lanterns.group);
    for (const [x, z] of MARKET_LANTERNS) this.nav.blockRect({ minX: x - 0.1, maxX: x + 0.1, minZ: z - 0.1, maxZ: z + 0.1 });

    // The canoe, tied up at a jetty while the player is ashore.
    this.moored = new THREE.Mesh(meshModel(canoeModel()), materials.voxel);
    this.moored.castShadow = true;
    this.moored.receiveShadow = true;
    this.moored.userData.canoe = true;
    this.group.add(this.moored);
    this.pickables.push(this.moored);
    this.moor(null);

    this.mist = new Mist(LAKE, this.terrain);
    this.group.add(this.mist.mesh);
    this.precip = new Precipitation(this.terrain);
    this.precip.setTrees([...props.canopies].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)));
    this.group.add(this.precip.group);
  }

  /** Ties the canoe up at a jetty (null: it's out on the water with the player). */
  moor(jettyId: string | null) {
    const j = LAKE_JETTIES.find((x) => x.id === jettyId);
    this.moored.visible = !!j;
    if (!j) return;
    this.canoeAt = j.id;
    const [x, z] = berthOf(j);
    this.moored.position.set(x, this.terrain.waterHeightAt(x, z) - 0.03, z);
    // Across the end of the jetty, at right angles to the deck (jetties run along x).
    this.moored.rotation.y = 0;
  }

  /** The water spot just past a jetty's tip, where the canoe comes in to land or pushes off. */
  berth(jettyId: string): [number, number] | null {
    const j = LAKE_JETTIES.find((x) => x.id === jettyId);
    return j ? this.waterNav.snap(...berthOf(j)) : null;
  }

  /** Where a lake station's world marker floats. */
  markerPoint(id: string, out: THREE.Vector3) {
    const def = stationById(id);
    if (!def || def.area !== 'lake') return null;
    const y = this.heights.get(id) ?? this.nav.heightAt(def.x, def.z);
    if (def.kind === 'berth') return out.set(def.spot[0], y + 0.9, def.spot[1]);
    return out.set(def.x, y + 2.5, def.z);
  }

  update(dt: number, time: number, night: number) {
    this.water.update(dt, time, night);
    this.lanterns.update(night);
  }
}

/** A standing figure, built like the player character but still: a stall keeper. */
function figure(look: LumberjackLook, material: THREE.Material) {
  const parts = lumberjack(look);
  const g = new THREE.Group();
  const part = (geo: THREE.BufferGeometry, px: number, py: number, pz: number) => {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = true;
    m.position.set(px * V, py * V, pz * V);
    g.add(m);
    return m;
  };
  part(meshModel(parts.torso), 0, 6, 0);
  part(meshModel(parts.head), 0, 12, 0);
  const leg = meshModel(parts.leg);
  part(leg, 2, 6, 0);
  part(leg, -2, 6, 0);
  part(meshModel(parts.armL), 5, 12, 0);
  part(meshModel(parts.armR), -5, 12, 0);
  return g;
}
