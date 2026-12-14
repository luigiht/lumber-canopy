import * as THREE from 'three';
import { BRIDGE, BRIDGE_PILLAR_TOP } from '@/voxel/models/ground';
import { Lanterns, type LanternSpot } from '@/world/lanterns';
import { IsoCamera } from './IsoCamera';
import { DayNight } from './DayNight';
import { Terrain } from '@/world/terrain';
import { Water } from '@/world/water';
import { Ground, Props, type PropInstance } from '@/world/props';
import { FarTerrain } from '@/world/farTerrain';
import { Mist } from '@/world/mist';
import { installRadialFog } from './radialFog';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutlinePass } from './OutlinePass';
import { createGradePass } from './GradePass';
import { toonMaterial } from './toon';
import { DebugConsole } from './DebugConsole';
import { detectQuality, type Quality } from './quality';
import { BODY, NavGrid, type Deck } from '@/world/nav';
import { Character, TargetMarker, type WorkMode } from '@/world/character';
import { Cabin } from '@/world/cabin';
import { Greenhouse } from '@/world/greenhouse';
import { BuildSite } from './BuildSite';
import { GREENHOUSE, GREENHOUSE_RECT } from '@/config/greenhouse';
import { Stations } from '@/world/stations';
import { Interior } from '@/world/interior';
import { Otter } from '@/world/otter';
import { Bird } from '@/world/bird';
import { BIRD_PERCHES } from '@/config/birds';
import { Wildlife, type WildPlace } from '@/world/wildlife';
import { IndoorGuest, OutdoorGuest } from '@/world/guest';
import type { GuestId } from '@/config/guests';
import { LakeArea, jettyDeck, jettyMesh } from '@/world/lake';
import { buildSpireHouseMeshes, requestSpireHouseMeshes, type SpireHouseMeshes } from '@/world/spireHouseMeshes';
import { JETTY, LAKE_JETTIES, RIVER_MOUTH, TRIP, VALLEY_JETTY, berthOf } from '@/config/lake';
import { canoe as canoeModel } from '@/voxel/models/lake';
import { meshModel } from '@/voxel/greedyMesh';
import { WILDLIFE_DEFS, WILDLIFE_IDS, type WildlifeId } from '@/config/wildlife';
import { INTERIOR, INTERIOR_SPOTS } from '@/config/interior';
import { HouseInterior } from '@/world/houseInterior';
import { HOUSE_DOOR_SPOT, HOUSE_STAIRS, houseRoomAt, type HouseFloor } from '@/config/houseInterior';
import { SPIRE_HOUSE, spireToWorld } from '@/config/spireHouse';
import type { SpeciesId } from '@/game/plants';
import { CABIN } from '@/config/cabin';
import { ARRIVAL, GATE_X, GROUND_LANTERNS, TAXI_LANE, stationById } from '@/config/stations';
import type { BuildState } from '@/game/store';
import type { CabinSave } from '@/game/save';
import type { ToolId } from '@/game/tools';
import { WORLD, roadCenterX, roadSlope } from '@/config/world';
import { SEASONS, WEATHER, daylight, firstDayOf, seasonMoment, seasonOf, type Season, type WeatherKind } from '@/config/seasons';
import { Weather, type WeatherSave } from './Weather';
import { canopyDepthMaterial, lookColor, lookValue, updateSeasonLook } from './seasonLook';
import { Precipitation } from '@/world/precipitation';
import { mistDensity } from '@/world/mist';

export interface EngineEvents {
  onHour?: (hour: number, day: number, elapsed: number) => void;
  onRotate?: (quarter: number) => void;
  onBuild?: (state: BuildState) => void;
  /** Pay for a cabin stage's materials. Return true if the player had them (and they were used). */
  payStage?: (stageIndex: number) => boolean;
  /** The same two for the greenhouse, and for the spire house at the lake. */
  onGreenhouseBuild?: (state: BuildState) => void;
  payGreenhouseStage?: (stageIndex: number) => boolean;
  onSpireHouseBuild?: (state: BuildState) => void;
  paySpireHouseStage?: (stageIndex: number) => boolean;
  /** The player reached a station they were sent to. */
  onArrive?: (stationId: string) => void;
  /** The player clicked somewhere and started walking. */
  onWalk?: () => void;
  /** The player tried to go past the gate (cabin side) before it opened. */
  onGate?: () => void;
  /** The taxi intro finished and the player has control. */
  onArrivalDone?: () => void;
  /** The weather turned (a new spell began). */
  onWeather?: (kind: WeatherKind) => void;
  /**
   * The player went inside or outside (the cabin in the valley, the spire house at the lake), changed
   * floor, or arrived in the valley or at the lake.
   */
  onArea?: (inside: boolean, floor: 0 | 1 | 2, area: 'valley' | 'lake') => void;
  /** The canoe trip: the screen should fade out, clear again, or the trip is over. */
  onTrip?: (phase: 'fade' | 'loading' | 'clear' | 'done', to: 'lake' | 'valley') => void;
  /** The player got into the canoe at the lake, or out of it (and where it's tied up now). */
  onRiding?: (on: boolean, jetty: string | null) => void;
  /** A timed task stopped early because the player walked away. */
  onTaskCancel?: () => void;
}

interface Task {
  stationId: string;
  face: [number, number];
  mode: WorkMode;
  duration: number;
  t: number;
  onDone?: () => void;
}

interface Arrival {
  phase: 'in' | 'stop' | 'out';
  t: number;
}

/**
 * The canoe trip between the valley and the lake: drift along `leave` (in the area being left) while
 * the screen fades, swap areas, then float in along `arrive` and step out.
 */
interface Trip {
  to: 'lake' | 'valley';
  /** 'load': the screen is dark, the area being built (the first time) and swapped in. */
  phase: 'leave' | 'load' | 'arrive';
  t: number;
  leave: Route;
  arrive: Route | null;
  faded: boolean;
  /** The other area is showing (behind the dark screen), and frames drawn of it since. */
  swapped: boolean;
  settle: number;
  /** The loading notice is up. */
  loading: boolean;
}

/** The lake being built a step at a time (see LakeArea.build), and the spire house's meshes once made. */
interface LakeLoad {
  lake: LakeArea;
  steps: Generator<string, void>;
  house: SpireHouseMeshes | null;
}

/** Frames drawn of the new area behind the dark screen before it clears: its shaders compile there. */
const SETTLE_FRAMES = 3;

/** A path for the canoe: points along the water, their running lengths, and how long to take. */
interface Route {
  pts: [number, number][];
  len: number[];
  seconds: number;
}

function route(pts: [number, number][], seconds: number): Route {
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, len, seconds };
}

/** Where along a route the canoe is at `u` (0..1 of its length), and which way it points. */
function along(r: Route, u: number): { x: number; z: number; yaw: number } {
  const total = r.len[r.len.length - 1] || 1;
  const d = Math.max(0, Math.min(1, u)) * total;
  let i = 1;
  while (i < r.len.length - 1 && r.len[i] < d) i++;
  const [ax, az] = r.pts[i - 1];
  const [bx, bz] = r.pts[i];
  const seg = r.len[i] - r.len[i - 1] || 1;
  const t = Math.max(0, Math.min(1, (d - r.len[i - 1]) / seg));
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw: Math.atan2(bx - ax, bz - az) };
}

/** Where the player stands outside the front door (bottom of the porch steps). */
const CABIN_DOOR_SPOT: [number, number] = stationById('door')!.spot;

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeIn = (t: number) => t ** 2.4;

/** Owns the renderer, scene and frame loop. React only mounts it and talks to it through methods. */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly iso: IsoCamera;
  readonly dayNight: DayNight;
  readonly terrain: Terrain;
  readonly props: Props;
  private readonly water: Water;
  private readonly composer: EffectComposer;
  private readonly outline: OutlinePass;
  private readonly bloom: UnrealBloomPass;
  private readonly grade: ShaderPass;
  readonly mist: Mist;
  nav: NavGrid;
  readonly character: Character;
  readonly stations: Stations;
  private readonly lanterns: Lanterns;
  private readonly marker = new TargetMarker();
  readonly cabin: Cabin;
  readonly greenhouse: Greenhouse;
  private readonly cabinSite: BuildSite;
  private readonly greenhouseSite: BuildSite;
  /** The spire house's building site, made with the lake (the first time the player paddles there). */
  private houseSite: BuildSite | null = null;
  /** How far the spire house was built in the save, until the lake is made and takes it over. */
  private houseSave: CabinSave | null = null;
  /** The spire house's rooms, made the first time the player goes in, and the plants in them till then. */
  private houseRooms: HouseInterior | null = null;
  private houseDecor: (SpeciesId | null)[] = [];
  /** In the spire house (at the lake), and the room the camera is on. */
  private inHouse = false;
  private houseRoom = '';
  /** The log pile on the greenhouse plot, and how much of it is left (1 whole, 0 cleared). */
  private readonly logPile: PropInstance | undefined;
  private pileScale = 1;
  /** What stands on the greenhouse plot as far as walking goes: the log pile, a building site, or the finished greenhouse. */
  private plotNav: 'pile' | 'site' | 'built' = 'pile';
  private buildSpeed = 1;
  private pending: string | null = null;
  private task: Task | null = null;
  private arrival: Arrival | null = null;
  private gate = false;
  readonly otter: Otter;
  readonly bird: Bird;
  readonly wildlife: Wildlife;
  /** A guest coming to the cabin, waiting at the porch, or going (outdoors). */
  readonly guest: OutdoorGuest;
  /** A guest staying the night, in the guest bedroom. */
  readonly guestInside: IndoorGuest;
  /** Everything outdoors; hidden while inside the cabin. */
  private readonly outside = new THREE.Group();
  /**
   * Everything placed or built in the valley (the cabin plot, benches, compost, delivery box, field,
   * lanterns and the otter). Hidden on the intro screens, so the land waits empty for the player.
   */
  private readonly settled = new THREE.Group();
  readonly interior: Interior;
  private navOutside!: NavGrid;
  private inside = false;
  /** At the lake (the valley is hidden), and the lake itself once it's been built. */
  private atLake = false;
  private lake: LakeArea | null = null;
  private lakeLoad: LakeLoad | null = null;
  private trip: Trip | null = null;
  /** Materials the lake is built with, kept for when it's first needed. */
  private readonly lakeMaterials: ConstructorParameters<typeof LakeArea>[0];
  /** The canoe tied up at the valley's jetty, once built (while the player's in the valley). */
  private readonly valleyCanoe: THREE.Mesh;
  private canoeBuilt = false;
  /** The floor the player is on, indoors: the cabin's 0 or 1, the spire house's 0 to 2. */
  private floor: 0 | 1 | 2 = 0;
  private outsideView: { x: number; z: number; zoom: number } | null = null;
  /** No clicks or keys move the player (during the taxi intro, or before the game starts). */
  inputLocked = true;
  private readonly pickables: THREE.Object3D[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly timer = new THREE.Timer();
  private readonly resizeObserver: ResizeObserver;
  private raf = 0;
  private time = 0;
  private hourEmitAt = 0;
  private readonly debug: DebugConsole;
  private readonly quality: Quality = detectQuality();
  private readonly tmp = new THREE.Vector3();
  readonly weather = new Weather();
  private readonly precip: Precipitation;
  /** Lightning: seconds to the next strike, and how far into the current flash. */
  private nextStrike = 4;
  private strikeT = -1;
  private roofed = 'false|false';
  private readonly waterTint = new THREE.Color();
  private readonly waterRef = new THREE.Color(SEASONS.Summer.look.water.tint);

  constructor(
    private readonly container: HTMLElement,
    private readonly events: EngineEvents = {},
  ) {
    installRadialFog();
    // The scene is drawn into the composer's own multisampled target; the canvas only takes the
    // final full-screen pass, so multisampling it would cost bandwidth for nothing.
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // Several passes render per frame; count them all and reset once per frame.
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.enabled = true;
    // The cabin rises layer by layer using clipping planes.
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Wide enough bounds to look over the road on the far side of the river.
    this.iso = new IsoCamera(15);
    this.iso.onRotate = (q) => this.events.onRotate?.(q);
    this.iso.attach(this.renderer.domElement);
    this.dayNight = new DayNight(this.scene, WORLD.mist.near, WORLD.mist.far);
    this.dayNight.key.shadow.mapSize.setScalar(this.quality.shadowMapSize);

    // Characters, animals and the interior keep their colours; the valley takes the season's look.
    const voxelMaterial = toonMaterial();
    const scenery = toonMaterial({}, {});
    this.terrain = new Terrain();
    const far = new FarTerrain(this.terrain);
    this.terrain.outsideHeight = (x, z) => far.heightAt(x, z);
    this.outside.add(far.buildMesh());
    for (const m of this.terrain.buildTerrainMeshes(scenery)) {
      this.outside.add(m);
      this.pickables.push(m);
    }
    this.water = new Water(this.terrain, far);
    this.outside.add(this.water.group);
    this.pickables.push(this.water.group);
    const propMaterials = { scenery, canopy: toonMaterial({}, { canopy: true }), canopyDepth: canopyDepthMaterial() };
    this.props = new Props(new Ground(this.terrain, far), propMaterials);
    this.lakeMaterials = { ...propMaterials, voxel: voxelMaterial };
    this.outside.add(this.props.group);

    // The player walks on the ground and across bridge decks.
    const decks: Deck[] = this.props.instances
      .filter((p) => p.model === 'bridge')
      .map((b) => {
        // Bridges run along x (rot 0); the deck is narrower than the abutments.
        const hx = BRIDGE.length / 32;
        const hz = BRIDGE.deckWidth / 32;
        return {
          minX: b.x - hx,
          maxX: b.x + hx,
          minZ: b.z - hz,
          maxZ: b.z + hz,
          y: b.y + BRIDGE.deckTop / 16,
          arch: BRIDGE.arch / 16,
          // Keep a body's width inside the railings; block the railings, pillars and the bank beside them.
          lane: hz - BODY - 0.05,
          fence: BRIDGE.width / 32 + BODY,
        };
      });
    // The canoe jetty: a short deck off the cabin-side bank, downstream of the bridge.
    const jettyY = Math.max(0, this.terrain.heightAt(VALLEY_JETTY.shore, VALLEY_JETTY.z)) + JETTY.deckY;
    decks.push(jettyDeck(VALLEY_JETTY, jettyY));
    for (const [key, mesh] of this.props.meshes) if (key.startsWith('bridge')) this.pickables.push(mesh);
    this.nav = NavGrid.forWorld(this.terrain, this.props.instances, decks);
    const cabinY = this.terrain.heightAt(CABIN.x, CABIN.z);
    this.cabin = new Cabin(cabinY);
    this.cabinSite = new BuildSite(this.cabin, CABIN.workSpot, {
      pay: (i) => this.events.payStage?.(i) ?? false,
      report: (s) => this.events.onBuild?.(s),
      onStart: () => this.nav.blockRect(this.cabin.footprint),
    });
    this.greenhouse = new Greenhouse(this.terrain.heightAt(GREENHOUSE.x, GREENHOUSE.z), scenery);
    this.greenhouseSite = new BuildSite(this.greenhouse, GREENHOUSE.workSpot, {
      pay: (i) => this.events.payGreenhouseStage?.(i) ?? false,
      report: (s) => this.events.onGreenhouseBuild?.(s),
    });
    this.greenhouseSite.open = false;
    this.logPile = this.props.instances.find((p) => p.model === 'logPile');
    this.outside.add(this.settled);
    this.settled.add(this.cabin.group, this.greenhouse.group);
    this.stations = new Stations(this.nav, scenery, cabinY);
    // Benches, the compost heap, the delivery box and the garden field are solid: paths (the player's and the otter's) go around them.
    for (const r of this.stations.footprints()) this.nav.blockRect(r);
    this.lanterns = new Lanterns(scenery, this.lanternSpots());
    this.settled.add(this.lanterns.group);
    // Ground lanterns are small, but nobody walks through them.
    for (const l of GROUND_LANTERNS) this.nav.blockRect({ minX: l.x - 0.1, maxX: l.x + 0.1, minZ: l.z - 0.1, maxZ: l.z + 0.1 });
    this.otter = this.createOtter(voxelMaterial);
    this.settled.add(this.otter.group);
    this.bird = new Bird(
      voxelMaterial,
      BIRD_PERCHES.map((p) => ({ x: p.x, y: this.nav.heightAt(p.x, p.z) + p.lift, z: p.z })),
    );
    this.settled.add(this.bird.group);
    this.wildlife = this.createWildlife(voxelMaterial);
    this.settled.add(this.wildlife.group);
    // Guests come up from the road verge where the taxi stops, and wait a step out from the porch
    // steps (clear of their foot, where the otter waits while the player's inside, and of the spots
    // for the porch planters).
    this.guest = new OutdoorGuest(
      this.nav,
      voxelMaterial,
      this.nav.snap(ARRIVAL.spawn.x, ARRIVAL.spawn.z),
      this.nav.snap(CABIN_DOOR_SPOT[0] + 0.6, CABIN_DOOR_SPOT[1] + 1.0),
      this.nav.snap(CABIN_DOOR_SPOT[0], CABIN_DOOR_SPOT[1]),
    );
    this.settled.add(this.guest.group);
    this.settled.add(this.stations.group);
    const jetty = jettyMesh(VALLEY_JETTY, jettyY, scenery);
    this.settled.add(jetty);
    this.pickables.push(jetty);
    this.valleyCanoe = new THREE.Mesh(meshModel(canoeModel()), voxelMaterial);
    const [bx, bz] = berthOf(VALLEY_JETTY);
    this.valleyCanoe.position.set(bx, this.terrain.waterHeightAt(bx, bz) - 0.03, bz);
    // Across the end of the jetty, at right angles to the deck, pointing downstream.
    this.valleyCanoe.rotation.y = 0;
    this.valleyCanoe.castShadow = true;
    this.valleyCanoe.visible = false;
    this.valleyCanoe.userData.stationId = VALLEY_JETTY.id;
    this.settled.add(this.valleyCanoe);
    this.pickables.push(this.valleyCanoe);
    const [sx, sz] = this.nav.snap(ARRIVAL.spawn.x, ARRIVAL.spawn.z);
    this.character = new Character(this.nav, sx, sz, voxelMaterial);
    this.character.group.visible = false;
    this.scene.add(this.character.group, this.marker.group);
    this.iso.onTap = (x, y) => this.onTap(x, y);
    this.mist = new Mist(WORLD, this.terrain);
    this.outside.add(this.mist.mesh);
    this.navOutside = this.nav;
    this.interior = new Interior(voxelMaterial);
    this.guestInside = new IndoorGuest(voxelMaterial);
    this.interior.group.add(this.guestInside.group);
    this.scene.add(this.outside, this.interior.group);
    this.precip = new Precipitation(this.terrain);
    // Leaves fall from the broadleaf trees nearest the clearing.
    this.precip.setTrees([...this.props.canopies].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)));
    this.outside.add(this.precip.group);
    // Photo mode's pretend seasons bring their own weather; the game (and the journal) never hears of it.
    this.weather.onChange = (kind) => {
      if (!this.photo) this.events.onWeather?.(kind);
    };

    // Illustrated look: render into a multisampled target with depth, ink the outlines, let lamps
    // bloom a little at night, then convert to display colours and grade them in one last pass.
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: this.quality.samples });
    rt.depthTexture = new THREE.DepthTexture(1, 1);
    // The composer draws the scene into its read buffer (renderTarget2); only that one needs
    // multisampling and depth. The passes after it write a plain target, so they pay no MSAA resolve.
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.composer.renderTarget2.dispose();
    this.composer.renderTarget2 = rt;
    this.composer.readBuffer = rt;
    this.composer.addPass(new RenderPass(this.scene, this.iso.camera));
    this.outline = new OutlinePass(this.iso.camera);
    this.outline.uniforms.fogNear.value = WORLD.mist.near;
    this.outline.uniforms.fogFar.value = WORLD.mist.far;
    this.composer.addPass(this.outline);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0, 0.5, 0.55);
    this.composer.addPass(this.bloom);
    this.grade = createGradePass();
    this.composer.addPass(this.grade);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    this.debug = new DebugConsole(container, this.renderer, () => ({
      hour: this.dayNight.hour.toFixed(2),
      day: this.dayNight.day,
      night: this.dayNight.nightFactor.toFixed(2),
      camera: `quarter ${this.iso.quarter}  target ${this.iso.target.x.toFixed(1)}, ${this.iso.target.z.toFixed(1)}`,
      cabin: `${this.cabin.phase} ${Math.round(this.cabin.progress * 100)}%`,
      season: (() => {
        const m = seasonMoment(this.dayNight.day, this.dayNight.hour);
        return `${m.season} (from ${m.from} ${Math.round(m.blend * 100)}%)  day ${this.dayNight.day}`;
      })(),
      weather: `${this.weather.kind} (from ${this.weather.from})  until +${(this.weather.until - this.dayNight.elapsed).toFixed(1)}h`,
      quality: `${this.quality.tier}  pixel ratio ${this.renderer.getPixelRatio()}  msaa ${this.quality.samples}  shadow ${this.quality.shadowMapSize}`,
      ground: `snow ${this.weather.snowCover.toFixed(2)}  wet ${this.weather.wet.toFixed(2)}`,
      player: `${this.character.x.toFixed(2)}, ${this.character.z.toFixed(2)}${this.character.walking ? '  walking' : ''}`,
    }));
    this.loop();
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.outline.uniforms.thickness.value = 1.6 * this.renderer.getPixelRatio();
    this.composer.setSize(w, h);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.iso.resize(w, h);
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.1);
    this.renderer.info.reset();
    this.time += dt;
    this.dayNight.update(dt);
    this.iso.update(dt);
    this.updateSeason(dt);
    if (this.atLake) this.lake?.update(dt, this.time, this.dayNight.nightFactor);
    else this.water.update(dt, this.time, this.dayNight.nightFactor);
    this.updateArrival(dt);
    this.updateTrip(dt);
    this.updatePending();
    this.updateBuild(dt);
    this.updateTask(dt);
    this.character.update(dt, this.time);
    // Indoors the otter waits on the porch, and by the canoe jetty while the player's at the lake.
    const jettySpot = stationById(VALLEY_JETTY.id)!.spot;
    this.otter.update(
      dt,
      this.time,
      this.atLake || this.trip ? { x: jettySpot[0], z: jettySpot[1] } : this.inside ? { x: CABIN_DOOR_SPOT[0], z: CABIN_DOOR_SPOT[1] } : this.character,
    );
    if (this.atLake && this.character.inCanoe && !this.trip && Math.hypot(this.character.x - RIVER_MOUTH.x, this.character.z - RIVER_MOUTH.z) < RIVER_MOUTH.r)
      this.startTrip('valley');
    this.bird.update(dt, this.time);
    this.wildlife.update(dt, this.time);
    this.guest.update(dt, this.time, this.away ? null : this.character);
    this.guestInside.update(dt, this.time, this.dayNight.hour);
    this.updateFishingLine();
    this.marker.update(dt, !this.character.walking);
    if (this.inside) {
      this.interior.update(this.iso.yawAngle, this.dayNight.nightFactor, this.cozy, this.character.x);
      this.followIntoWing();
    }
    if (this.inHouse && this.houseRooms) {
      this.houseRooms.update(this.iso.yawAngle, this.dayNight.nightFactor, this.cozy, this.character.x, this.character.z);
      this.followHouseRoom();
    }
    (this.atLake && this.lake ? this.lake.mist : this.mist).update(
      dt,
      this.time,
      this.dayNight.hour,
      this.dayNight.background,
      this.dayNight.nightFactor,
      this.iso.yawAngle,
    );
    this.outline.uniforms.fogColor.value.copy(this.dayNight.background);
    this.outline.uniforms.fogNear.value = this.dayNight.fog.near;
    this.outline.uniforms.fogFar.value = this.dayNight.fog.far;
    const glow = this.dayNight.nightFactor * 0.6;
    this.bloom.strength = glow;
    this.bloom.enabled = glow > 0.02;
    this.updateDetail();
    this.composer.render(dt);
    this.debug.frame(dt);

    // In photo mode the clock stands still, and its pretend time and season stay out of the game.
    if (!this.photo && this.time >= this.hourEmitAt) {
      this.hourEmitAt = this.time + 0.25;
      this.events.onHour?.(this.dayNight.hour, this.dayNight.day, this.dayNight.elapsed);
    }
  };

  /** Far trees take their detail from how big a prop voxel (1/16 tile) is on screen. */
  private updateDetail() {
    const c = this.iso.camera;
    const px = this.renderer.domElement.width / (c.right - c.left) / 16;
    this.props.setDetail(px);
    this.lake?.props.setDetail(px);
  }

  // ---- Seasons and weather --------------------------------------------------------------------

  /** Cabin cosiness from the season: thicker smoke, warmer windows, a brighter fire. */
  private cozy = 0;

  /** Moves the season look, the weather and its effects to the clock. */
  private updateSeason(dt: number) {
    const dn = this.dayNight;
    const moment = seasonMoment(dn.day, dn.hour);
    const { sunrise, sunset } = daylight(dn.day, dn.hour);
    dn.sunrise = sunrise;
    dn.sunset = sunset;
    this.weather.update(dn.elapsed, dn.day, dn.hour);
    const w = this.weather.now;

    lookColor(dn.skyTint, moment, (l) => l.sky);
    lookColor(dn.sunTint, moment, (l) => l.sun);
    lookColor(dn.ambientTint, moment, (l) => l.ambient);
    dn.sunStrength = lookValue(moment, (l) => l.sunIntensity);
    dn.cloud = w.cloud;
    dn.fogAmount = w.fog;
    // The flash only lights up the outdoors, not the rooms indoors.
    const flash = this.updateLightning(dt, w.storm);
    dn.flash = this.inside || this.inHouse ? 0 : flash;

    updateSeasonLook({ moment, snow: this.weather.snowCover, wet: this.weather.wet, rain: w.rain, time: this.time });
    lookColor(this.waterTint, moment, (l) => l.water.tint);
    const ref = this.waterRef;
    this.waterTint.setRGB(this.waterTint.r / ref.r, this.waterTint.g / ref.g, this.waterTint.b / ref.b);
    const flow = lookValue(moment, (l) => l.water.flow) * (1 + w.rain * 0.15);
    const ice = lookValue(moment, (l) => l.water.ice);
    this.water.setSeason(this.waterTint, flow, ice);
    this.lake?.water.setSeason(this.waterTint, flow, ice);
    const mistOverride = w.fog > 0.02 ? Math.max(mistDensity(dn.hour), w.fog) : null;
    this.mist.densityOverride = mistOverride;
    if (this.lake) this.lake.mist.densityOverride = mistOverride;
    this.cozy = lookValue(moment, (l) => l.cozy);

    // Falling leaves in autumn (more in the wind), petals in spring.
    const leafFall = lookValue(moment, (l) => l.leafFall);
    const petals = lookValue(moment, (l) => l.petals);
    this.precip.setLeafColors(petals > leafFall ? [0xf0c4cf, 0xf6e9ec, 0xe8a8b8] : SEASONS.Autumn.look.leaves);
    (this.atLake && this.lake ? this.lake.precip : this.precip).update(this.time, this.iso.target, {
      rain: w.rain,
      snow: w.snow,
      wind: w.wind,
      leafFall: Math.min(1, Math.max(petals * 0.5, leafFall * (0.35 + w.wind * 0.65))),
      windLeaves: leafFall * Math.max(0, w.wind - 0.4) * 1.6,
      light: Math.max(0.15, 1 - dn.nightFactor) * (1 - w.cloud * 0.25),
    });
  }

  /** Lightning flashes during storms. Returns the flash. */
  private updateLightning(dt: number, storm: number) {
    if (storm < 0.5) {
      this.strikeT = -1;
      return 0;
    }
    this.nextStrike -= dt;
    if (this.nextStrike <= 0) {
      this.nextStrike = 7 + Math.random() * 14;
      this.strikeT = 0;
    }
    if (this.strikeT < 0) return 0;
    this.strikeT += dt;
    const t = this.strikeT;
    if (t > 0.5) this.strikeT = -1;
    // A bright flicker, a pause, then a fading second flash.
    return t < 0.07 ? 1 : t < 0.16 ? 0.15 : t < 0.22 ? 0.75 : Math.max(0, 0.75 - (t - 0.22) * 3);
  }

  /** Debug: jump ahead to the second day of `season` (so its colours have fully blended in). */
  jumpToSeason(season: Season) {
    const dn = this.dayNight;
    let day = firstDayOf(season, dn.day) + 1;
    if (day < dn.day) day += 28;
    dn.day = day;
    this.events.onHour?.(dn.hour, dn.day, dn.elapsed);
  }

  /** Debug: switch the weather now. */
  forceWeather(kind: WeatherKind) {
    this.weather.force(kind, this.dayNight.elapsed);
  }

  /** Rain and snow stop at the rooflines of the cabin and the greenhouse once they're built. */
  private updateRoof() {
    const key = `${this.cabin.phase === 'done'}|${this.greenhouse.phase === 'done'}`;
    if (key === this.roofed) return;
    this.roofed = key;
    this.precip.setRoofs([this.cabin, this.greenhouse].filter((b) => b.phase === 'done').map((b) => b.group));
  }

  // ---- Arrival by taxi ------------------------------------------------------------------------

  /** Plays the taxi drop-off on the road, then hands control to the player. */
  playArrival() {
    this.inputLocked = true;
    this.character.group.visible = false;
    this.stations.taxi.visible = true;
    this.placeTaxi(ARRIVAL.taxiFrom);
    this.iso.focus(ARRIVAL.taxiStop.x - 2.5, ARRIVAL.taxiStop.z);
    this.arrival = { phase: 'in', t: 0 };
  }

  /** Puts the taxi at `z` along the road, in its lane and facing along the curve. */
  private placeTaxi(z: number) {
    const taxi = this.stations.taxi;
    const slope = roadSlope(z);
    // Lane offset is perpendicular to the road, so it follows the bends.
    const n = Math.hypot(1, slope);
    const x = roadCenterX(z) + TAXI_LANE / n;
    taxi.position.set(x, this.terrain.heightAt(x, z) + this.groundOutside(x, z), z - (TAXI_LANE * slope) / n);
    taxi.rotation.y = Math.atan2(slope, 1);
  }

  /** Far-terrain height where the detailed terrain doesn't reach (the road continues into the mist). */
  private groundOutside(x: number, z: number) {
    return this.terrain.colAt(x, z) < 0 ? this.terrain.outsideHeight(x, z) : 0;
  }

  private updateArrival(dt: number) {
    const a = this.arrival;
    if (!a) return;
    a.t += dt;
    const taxi = this.stations.taxi;
    const { taxiFrom, taxiTo, taxiStop, spawn } = ARRIVAL;
    if (a.phase === 'in') {
      const t = Math.min(1, a.t / 4.2);
      this.placeTaxi(taxiFrom + (taxiStop.z - taxiFrom) * easeOut(t));
      if (t >= 1) Object.assign(a, { phase: 'stop', t: 0 });
    } else if (a.phase === 'stop') {
      if (a.t > 0.5 && !this.character.group.visible) {
        const [sx, sz] = this.nav.snap(spawn.x, spawn.z);
        this.character.place(sx, sz);
        this.character.face(GATE_X, ARRIVAL.spawn.z - 0.6);
        this.character.group.visible = true;
      }
      if (a.t > 1.3) Object.assign(a, { phase: 'out', t: 0 });
    } else {
      const t = Math.min(1, a.t / 3.4);
      this.placeTaxi(taxiStop.z + (taxiTo - taxiStop.z) * easeIn(t));
      if (t >= 1) {
        taxi.visible = false;
        this.arrival = null;
        this.inputLocked = false;
        this.events.onArrivalDone?.();
      }
    }
  }

  // ---- Saving and restoring -------------------------------------------------------------------

  /** Restores a saved game: clock, cabin, where the player stood. */
  restore(save: {
    clock: { hour: number; day: number; elapsed: number };
    cabin: CabinSave;
    player: { x: number; z: number } | null;
    weather?: WeatherSave;
    greenhouse?: { started: boolean };
    greenhouseBuild?: CabinSave;
    spireHouseBuild?: CabinSave;
  }) {
    this.dayNight.day = save.clock.day;
    this.dayNight.elapsed = save.clock.elapsed;
    this.weather.restore(save.weather, save.clock.elapsed, save.clock.day);
    this.setHour(save.clock.hour);
    this.cabin.restore(save.cabin.phase, save.cabin.stageIndex, save.cabin.stageT);
    if (this.cabin.phase !== 'plot') this.nav.blockRect(this.cabin.footprint);
    this.cabinSite.paidStage = save.cabin.paidStage;
    const gh = save.greenhouseBuild;
    if (gh) {
      this.greenhouse.restore(gh.phase, gh.stageIndex, gh.stageT);
      this.greenhouseSite.paidStage = gh.paidStage;
    }
    this.greenhouseSite.open = save.greenhouse?.started === true;
    this.cabinSite.resync();
    this.greenhouseSite.resync();
    this.updatePlot();
    this.updateRoof();
    // The spire house: kept until the lake is made (or applied now, if it already is).
    this.houseSave = save.spireHouseBuild ?? null;
    const lake = this.lake;
    if (lake && this.houseSite && this.houseSave && lake.spireHouse.phase === 'plot') {
      lake.spireHouse.restore(this.houseSave.phase, this.houseSave.stageIndex, this.houseSave.stageT);
      this.houseSite.paidStage = this.houseSave.paidStage;
      this.houseSite.resync();
    }
    // A game always starts in the valley, on foot.
    if (this.inHouse) this.leaveHouse();
    this.trip = null;
    this.character.setRiding(false);
    this.events.onRiding?.(false, null);
    if (this.atLake) this.swapArea(false);
    const p = save.player ?? ARRIVAL.spawn;
    const [x, z] = this.nav.snap(p.x, p.z);
    this.character.place(x, z);
    this.character.group.visible = true;
    this.iso.focus(x - 2, z);
    this.inputLocked = false;
  }

  /** The parts of the save the engine owns (in photo mode, the real clock and weather, not the pretend ones). */
  snapshot() {
    const p = this.photo;
    return {
      clock: { hour: p ? p.hour : this.dayNight.hour, day: p ? p.day : this.dayNight.day, elapsed: this.dayNight.elapsed },
      cabin: {
        phase: this.cabin.phase,
        stageIndex: this.cabin.stageIndex,
        stageT: this.cabin.stageT,
        paidStage: this.cabinSite.paidStage,
      } satisfies CabinSave,
      greenhouseBuild: {
        phase: this.greenhouse.phase,
        stageIndex: this.greenhouse.stageIndex,
        stageT: this.greenhouse.stageT,
        paidStage: this.greenhouseSite.paidStage,
      } satisfies CabinSave,
      // Until the lake has been made, the save's spire house is carried over as it was.
      spireHouseBuild: (this.lake && this.houseSite
        ? {
            phase: this.lake.spireHouse.phase,
            stageIndex: this.lake.spireHouse.stageIndex,
            stageT: this.lake.spireHouse.stageT,
            paidStage: this.houseSite.paidStage,
          }
        : (this.houseSave ?? { phase: 'plot', stageIndex: 0, stageT: 0, paidStage: -1 })) satisfies CabinSave,
      weather: p ? p.weather : this.weather.snapshot(),
      // Saved games always resume in the valley outdoors: just outside the door if you were inside,
      // on the canoe jetty if you were at the lake or on the way.
      player: this.atLake || this.trip
        ? { x: stationById(VALLEY_JETTY.id)!.spot[0], z: stationById(VALLEY_JETTY.id)!.spot[1] }
        : this.inside
        ? { x: CABIN_DOOR_SPOT[0], z: CABIN_DOOR_SPOT[1] }
        : this.character.group.visible
          ? { x: this.character.x, z: this.character.z }
          : null,
    };
  }

  // ---- Player commands ------------------------------------------------------------------------

  /** Intro screens show only the empty landscape: nothing built or placed yet, no otter. */
  setIntroMode(on: boolean) {
    this.settled.visible = !on;
  }

  /** While on, the player can't cross to the cabin side of the river. */
  setGate(on: boolean) {
    this.gate = on;
  }

  setTool(id: ToolId | null) {
    this.character.setTool(id);
  }

  /** Cabin build speed from the hammer level. */
  setBuildSpeed(mult: number) {
    this.buildSpeed = mult;
  }

  /** Display brightness (1 = default). */
  setBrightness(value: number) {
    this.grade.uniforms.brightness.value = value;
  }

  private blockedByGate(x: number) {
    if (this.gate && !this.away && x < GATE_X) {
      this.events.onGate?.();
      return true;
    }
    return false;
  }

  private walkPath(to: [number, number]) {
    const path = this.nav.findPath([this.character.x, this.character.z], to);
    if (!path) return false;
    this.character.walk(path);
    const [tx, tz] = path[path.length - 1];
    this.marker.show(tx, this.nav.heightAt(tx, tz), tz);
    return true;
  }

  /** Sends the player to a station; `onArrive` fires when they get there. */
  goTo(stationId: string) {
    const def = stationById(stationId);
    if (!def || this.inputLocked || this.blockedByGate(def.spot[0])) return false;
    // Stations belong to one place: the valley, one floor of the cabin, the lake, or one floor of the spire house.
    if ((def.area ?? 'valley') !== this.areaHere || ((this.inside || this.inHouse) && (def.floor ?? 0) !== this.floor)) return false;
    // Paddling: only the jetties can be reached, by water.
    if (this.character.inCanoe) return def.kind === 'berth' ? this.paddleToBerth(def.id) : false;
    this.stopTask();
    if (!this.walkPath(def.spot)) return false;
    this.pending = stationId;
    this.notHeading();
    return true;
  }

  /** Sends the player to the cabin site to build. */
  goBuild() {
    this.goToSite(this.cabinSite);
  }

  /** Sends the player to the greenhouse plot to build (once the project is started). */
  goBuildGreenhouse() {
    if (this.greenhouseSite.open) this.goToSite(this.greenhouseSite);
  }

  /** Sends the player to the spire house's front steps to build (at the lake, on foot). */
  goBuildSpireHouse() {
    if (this.houseSite) this.goToSite(this.houseSite);
  }

  private goToSite(site: BuildSite) {
    // The cabin and the greenhouse are built in the valley, the spire house at the lake (on foot).
    const here = site === this.houseSite ? this.atLake && !this.inHouse && !this.character.inCanoe && !this.trip : !this.away;
    if (this.inputLocked || !here || this.blockedByGate(site.spot.x)) return;
    this.stopTask();
    this.pending = null;
    this.notHeading();
    if (this.walkPath([site.spot.x, site.spot.z])) site.heading = true;
  }

  /** The player has been sent somewhere other than a building site. */
  private notHeading() {
    this.cabinSite.heading = false;
    this.greenhouseSite.heading = false;
    if (this.houseSite) this.houseSite.heading = false;
  }

  /** The greenhouse project has been started at the workbench: its plot is open for building. */
  startGreenhouse() {
    this.greenhouseSite.open = true;
  }

  /** Works at a station for `seconds` (swinging the held tool), then calls `onDone`. */
  work(stationId: string, seconds: number, onDone: () => void) {
    const def = stationById(stationId);
    if (!def) return;
    this.task = { stationId, face: def.face, mode: 'swing', duration: seconds, t: 0, onDone };
  }

  /** Holds the rod out over the water until `stopTask`. */
  fish(stationId: string) {
    const def = stationById(stationId);
    if (!def) return;
    this.task = { stationId, face: def.face, mode: 'fish', duration: Infinity, t: 0 };
  }

  stopTask() {
    this.task = null;
  }

  /** The current timed task, for progress bars. */
  get taskState() {
    const t = this.task;
    return t ? { stationId: t.stationId, mode: t.mode, progress: Number.isFinite(t.duration) ? t.t / t.duration : 0 } : null;
  }

  private updatePending() {
    if (!this.pending || this.character.walking) return;
    const id = this.pending;
    if (id.startsWith('land:')) {
      this.pending = null;
      this.land(id.slice(5));
      return;
    }
    if (id === 'bird') {
      this.pending = null;
      const b = this.bird;
      if (b.here && Math.hypot(this.character.x - b.x, this.character.z - b.z) < 2.2) {
        this.character.face(b.x, b.z);
        this.events.onArrive?.('bird');
      }
      return;
    }
    if (id === 'wildlife') {
      this.pending = null;
      const v = this.wildlife.waiting;
      if (v && Math.hypot(this.character.x - v.group.position.x, this.character.z - v.group.position.z) < 2.8) {
        this.character.face(v.group.position.x, v.group.position.z);
        this.events.onArrive?.('wildlife');
      }
      return;
    }
    if (id === 'guest') {
      this.pending = null;
      const p = this.guest.state === 'waiting' ? this.guest.position : null;
      if (p && Math.hypot(this.character.x - p.x, this.character.z - p.z) < 2.4) {
        this.character.face(p.x, p.z);
        this.events.onArrive?.('guest');
      }
      return;
    }
    if (id === 'otter') {
      this.pending = null;
      const o = this.otter;
      if (Math.hypot(this.character.x - o.x, this.character.z - o.z) < 1.8) {
        this.character.face(o.x, o.z);
        this.events.onArrive?.('otter');
      }
      return;
    }
    const def = stationById(this.pending);
    this.pending = null;
    if (def && Math.hypot(this.character.x - def.spot[0], this.character.z - def.spot[1]) < 1.2) {
      this.character.face(def.face[0], def.face[1]);
      this.events.onArrive?.(id);
    }
  }

  private updateTask(dt: number) {
    const t = this.task;
    if (!t) return;
    if (this.character.walking) {
      this.task = null;
      this.events.onTaskCancel?.();
      return;
    }
    t.t += dt;
    if (t.t >= t.duration) {
      this.task = null;
      t.onDone?.();
    }
  }

  private updateFishingLine() {
    const { bobber, line } = this.stations;
    const fishing = this.task?.mode === 'fish';
    bobber.visible = fishing;
    line.visible = fishing;
    if (!fishing) return;
    const [fx, fz] = this.task!.face;
    const bob = Math.sin(this.time * 2.4) * 0.02;
    bobber.position.set(fx, this.terrain.waterHeightAt(fx, fz) + bob, fz);
    const pos = line.geometry.attributes.position as THREE.BufferAttribute;
    this.character.rodTip(this.tmp);
    pos.setXYZ(0, this.tmp.x, this.tmp.y, this.tmp.z);
    pos.setXYZ(1, bobber.position.x, bobber.position.y + 0.1, bobber.position.z);
    pos.needsUpdate = true;
  }

  // ---- Building sites: the cabin and the greenhouse ---------------------------------------------

  private atSpot(spot: { x: number; z: number }) {
    const c = this.character;
    return !c.walking && Math.hypot(c.x - spot.x, c.z - spot.z) < 0.6;
  }

  /** Pays for, advances and reports both builds; being at a site's work spot is what builds it. */
  private updateBuild(dt: number) {
    const free = !this.away && !this.task && this.character.group.visible;
    const walking = this.character.walking;
    const night = this.dayNight.nightFactor;
    const cabinWork = this.cabinSite.update(this.time, free && this.atSpot(CABIN.workSpot), walking);
    this.cabin.update(dt, this.time, night, cabinWork, this.buildSpeed, this.cozy);
    const ghWork = this.greenhouseSite.update(this.time, free && this.atSpot(GREENHOUSE.workSpot), walking);
    const gh = this.greenhouse;
    gh.update(dt, ghWork, this.buildSpeed, {
      night,
      snow: this.weather.snowCover,
      cutaway: !this.away && gh.contains(this.character.x, this.character.z),
      yaw: this.iso.yawAngle,
      age: gh.builtDay === null ? 0 : this.dayNight.day + this.dayNight.hour / 24 - gh.builtDay,
    });
    this.updatePlot();
    this.updateRoof();
    this.lanterns.update(night);
    // The spire house, at the lake: built from its front steps.
    const houseSite = this.houseSite;
    const lake = this.lake;
    let houseWork = false;
    if (houseSite && lake) {
      const atHouse = this.atLake && !this.inHouse && !this.trip && !this.task && !this.character.inCanoe && this.atSpot(SPIRE_HOUSE.workSpot);
      houseWork = houseSite.update(this.time, atHouse, walking);
      lake.spireHouse.update(dt, houseWork, this.buildSpeed, night);
      if (this.atLake) houseSite.report(this.time);
    }
    if (this.task) this.character.setWorkTarget(this.task.face, this.task.mode);
    else this.character.setWorkTarget(cabinWork ? [CABIN.x, CABIN.z] : ghWork ? [GREENHOUSE.x, GREENHOUSE.z] : houseWork ? spireToWorld(0, 4) : null);
    this.cabinSite.report(this.time);
    this.greenhouseSite.report(this.time);
  }

  /**
   * Keeps the greenhouse plot in step with its build: the log pile shrinks away as it's cleared, the
   * plot is a closed building site while the greenhouse goes up, and once it's finished the player
   * can walk in through the door and along the aisle.
   */
  private updatePlot() {
    const gh = this.greenhouse;
    const cleared = gh.phase === 'done' || gh.stageIndex >= 1;
    const scale = cleared ? 0 : gh.phase === 'building' ? 1 - gh.stageT : 1;
    if (scale !== this.pileScale && this.logPile) {
      this.pileScale = scale;
      this.props.setScale(this.logPile, scale);
    }
    const state = gh.phase === 'done' ? 'built' : cleared ? 'site' : 'pile';
    if (state === this.plotNav) return;
    // A footpath from the clearing to the door appears once the greenhouse is finished.
    this.terrain.setGreenhousePath(state === 'built');
    const nav = this.navOutside;
    if (this.plotNav === 'pile' && this.logPile) nav.removeProp(this.logPile);
    if (this.plotNav === 'site') nav.unblockRect(GREENHOUSE_RECT);
    if (state === 'site') nav.blockRect(GREENHOUSE_RECT);
    if (state === 'built') for (const r of gh.solids()) nav.blockRect(r);
    this.plotNav = state;
  }

  // ---- Screen anchors -------------------------------------------------------------------------

  /** Screen position (CSS px, relative to the canvas) of a world point, or null if off-screen. */
  toScreen(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).project(this.iso.camera);
    if (v.z < -1 || v.z > 1) return null;
    const el = this.renderer.domElement;
    return { x: ((v.x + 1) / 2) * el.clientWidth, y: ((1 - v.y) / 2) * el.clientHeight };
  }

  /** Where build prompts are anchored: above the work spot. */
  buildAnchor() {
    const { x, z } = CABIN.workSpot;
    return this.toScreen(x, this.nav.heightAt(x, z) + 1.9, z);
  }

  /** Where the greenhouse's build prompt is anchored: over the plot, above the log pile and then the roof as it goes up. */
  greenhouseAnchor() {
    const gh = this.greenhouse;
    const lift = gh.phase === 'done' || gh.stageIndex >= 3 ? 2.9 : 1.6;
    return this.toScreen(GREENHOUSE.x, gh.group.position.y + lift, GREENHOUSE.z);
  }

  /** Where a station's marker floats on screen. */
  stationAnchor(id: string) {
    const p = this.inside
      ? this.interior.markerPoint(id, this.tmp)
      : this.inHouse
        ? (this.houseRooms?.markerPoint(id, this.tmp) ?? null)
        : this.atLake
        ? (this.lake?.markerPoint(id, this.tmp) ?? null)
        : this.stations.markerPoint(id, this.tmp);
    return p ? this.toScreen(p.x, p.y, p.z) : null;
  }

  /** Just above the player's head, for task progress. */
  // ---- Otter ----------------------------------------------------------------------------------

  /**
   * The otter's spot on the east bank just downstream of the bridge (reachable during the
   * tutorial), and dive points on both banks of the play area.
   */
  private createOtter(material: THREE.Material) {
    const { stream } = WORLD;
    const bankOffset = stream.halfWidth + 0.45;
    const bankAt = (z: number, side: 1 | -1): [number, number] =>
      this.nav.snap(this.terrain.streamXAt(z) + side * bankOffset, z);
    const home = bankAt(2.6, 1);
    // Only banks the otter can actually walk to (some are boxed in by the rock ledge or trees).
    const divePoints = [-5, -2.6, 2, 5.2, 9]
      .flatMap((z) =>
        ([1, -1] as const).map((side) => ({ bank: bankAt(z, side), water: [this.terrain.streamXAt(z), z] as [number, number] })),
      )
      .filter((d) => this.nav.findPath(home, d.bank) !== null);
    return new Otter(this.nav, this.terrain, material, home, divePoints);
  }

  /** Friendship on: the otter follows the player. */
  setOtterFriend(on: boolean) {
    this.otter.setFriend(on, this.character);
  }

  /** Sends the otter to fetch something from the river; `onReturn` fires when it's back. */
  otterFetch(onReturn: () => void) {
    this.otter.fetch(this.inside ? { x: CABIN_DOOR_SPOT[0], z: CABIN_DOOR_SPOT[1] } : this.character, onReturn);
  }

  /** Walks the player over to the otter; `onArrive('otter')` fires there. */
  goToOtter() {
    if (this.inputLocked || this.away || this.otter.busy) return false;
    this.stopTask();
    const o = this.otter;
    if (Math.hypot(this.character.x - o.x, this.character.z - o.z) < 1.8) {
      this.pending = 'otter';
      return true;
    }
    if (this.blockedByGate(o.x) || !this.walkPath([o.x, o.z])) return false;
    this.pending = 'otter';
    this.notHeading();
    return true;
  }

  /** The otter is out of the water and close to the player, outdoors (for its celebration). */
  otterNearPlayer() {
    const o = this.otter;
    const c = this.character;
    return !this.away && !o.busy && o.group.visible && c.group.visible && Math.hypot(c.x - o.x, c.z - o.z) < 4;
  }

  /** A happy hop and wiggle (best friends, or a new name). */
  otterCelebrate() {
    this.otter.celebrate();
  }

  /** Where the otter's marker floats, or null while it's out of sight. */
  otterAnchor() {
    const o = this.otter;
    if (this.away || !o.group.visible) return null;
    return this.toScreen(o.x, o.group.position.y + 0.85, o.z);
  }

  /** A bird flies in to a perch near the cabin; false if one's already about. */
  birdArrive() {
    return this.bird.arrive();
  }

  birdLeave() {
    this.bird.leave();
  }

  /** The fed bird flies off for a gift; `onReturn` fires when it's back, then it leaves on its own. */
  birdFetch(onReturn: () => void) {
    return this.bird.fetch(onReturn);
  }

  /** Walks the player over to the waiting bird; `onArrive('bird')` fires there. */
  goToBird() {
    const b = this.bird;
    if (this.inputLocked || this.away || !b.here) return false;
    this.stopTask();
    if (Math.hypot(this.character.x - b.x, this.character.z - b.z) < 2.2) {
      this.pending = 'bird';
      return true;
    }
    const stand = BIRD_PERCHES[b.perchIndex]?.stand ?? [b.x, b.z];
    if (this.blockedByGate(stand[0]) || !this.walkPath(this.nav.snap(stand[0], stand[1]))) return false;
    this.pending = 'bird';
    this.notHeading();
    return true;
  }

  /** Where the bird's marker floats, or null while none is waiting. */
  birdAnchor() {
    const b = this.bird;
    if (this.away || !b.here) return null;
    return this.toScreen(b.x, b.y + 0.6, b.z);
  }

  // ---- Seasonal wildlife ----------------------------------------------------------------------

  /**
   * Resolves each visitor's spots from config: on the stream (across from its centre line, with the
   * player's spot on the bank) or on land. Spots the player can't walk up to from the cabin are dropped.
   */
  private createWildlife(material: THREE.Material) {
    const { stream } = WORLD;
    const start = this.nav.snap(CABIN_DOOR_SPOT[0], CABIN_DOOR_SPOT[1]);
    const places = {} as Record<WildlifeId, WildPlace[]>;
    for (const id of WILDLIFE_IDS) {
      places[id] = WILDLIFE_DEFS[id].spots.flatMap((s): WildPlace[] => {
        let place: WildPlace;
        if (s.on === 'stream') {
          const cx = this.terrain.streamXAt(s.z);
          const x = cx + s.offset;
          const y = id === 'ducks' ? this.terrain.waterHeightAt(x, s.z) : this.terrain.heightAt(x, s.z);
          const stand = this.nav.snap(cx + s.bank * (stream.halfWidth + 0.55), s.z);
          // Side-on to the default camera, so their outlines read: ducks face left; the heron either way.
          const yaw = id === 'ducks' || Math.random() < 0.5 ? -Math.PI / 4 : (Math.PI * 3) / 4;
          place = { x, y, z: s.z, stand, yaw };
        } else {
          const stand = this.nav.snap(s.stand[0], s.stand[1]);
          place = { x: s.x, y: this.terrain.heightAt(s.x, s.z), z: s.z, stand, from: s.from, yaw: Math.atan2(stand[0] - s.x, stand[1] - s.z) };
        }
        return this.nav.findPath(start, place.stand) ? [place] : [];
      });
    }
    return new Wildlife(material, this.terrain, places);
  }

  wildlifeArrive(id: WildlifeId) {
    return this.wildlife.arrive(id);
  }

  wildlifeLeave() {
    this.wildlife.leave();
  }

  /** The visitor eats the seed; `onFed` fires when it's done, then it leaves on its own. */
  wildlifeFeed(onFed: () => void) {
    return this.wildlife.feed(onFed);
  }

  /** Walks the player over to the waiting visitor; `onArrive('wildlife')` fires there. */
  goToWildlife() {
    const v = this.wildlife.waiting;
    if (this.inputLocked || this.away || !v?.place) return false;
    this.stopTask();
    const { x, z } = v.group.position;
    if (Math.hypot(this.character.x - x, this.character.z - z) < 2.2) {
      this.pending = 'wildlife';
      return true;
    }
    const [sx, sz] = v.place.stand;
    if (this.blockedByGate(sx) || !this.walkPath([sx, sz])) return false;
    this.pending = 'wildlife';
    this.notHeading();
    return true;
  }

  /** Where the visitor's marker floats, or null while none is waiting. */
  wildlifeAnchor() {
    const v = this.wildlife.waiting;
    if (this.away || !v) return null;
    const p = v.group.position;
    return this.toScreen(p.x, p.y + v.markerHeight, p.z);
  }

  // ---- Guests ---------------------------------------------------------------------------------

  /** A guest walks up from the road to the porch; false if they can't get there. */
  guestArrive(id: GuestId) {
    return this.guest.arrive(id);
  }

  /** A guest already waiting at the porch (a game loaded during a visit). */
  guestAtPorch(id: GuestId) {
    this.guest.placeAtPorch(id);
  }

  /** The guest at the porch goes back down to the road. */
  guestLeave() {
    this.guest.leave();
  }

  /** The guest at the porch goes in at the door (and is then in the guest bedroom, see `setGuestIndoors`). */
  guestEnter() {
    this.guest.enter();
  }

  /** The morning after: the guest comes out of the door and walks away down to the road. */
  guestDepart(id: GuestId) {
    this.guest.depart(id);
  }

  /** No guest outdoors at all (another game was loaded). */
  guestHide() {
    this.guest.hide();
  }

  /** Who's staying in the guest bedroom, or nobody. */
  setGuestIndoors(id: GuestId | null) {
    this.guestInside.set(id);
  }

  /** The player is in the guest bedroom (upstairs in the wing), where a guest is sleeping. */
  get inGuestRoom() {
    return this.inside && this.floor === 1 && this.character.x < INTERIOR.minX;
  }

  /** Walks the player over to the guest waiting at the porch; `onArrive('guest')` fires there. */
  goToGuest() {
    const p = this.guest.state === 'waiting' ? this.guest.position : null;
    if (this.inputLocked || this.away || !p) return false;
    this.stopTask();
    if (Math.hypot(this.character.x - p.x, this.character.z - p.z) < 2.2) {
      this.pending = 'guest';
      return true;
    }
    if (this.blockedByGate(p.x) || !this.walkPath(this.nav.snap(p.x, p.z + 1.2))) return false;
    this.pending = 'guest';
    this.notHeading();
    return true;
  }

  /** Where the waiting guest's marker floats, or null while none is waiting. */
  guestAnchor() {
    const p = this.guest.state === 'waiting' ? this.guest.position : null;
    if (this.away || !p) return null;
    return this.toScreen(p.x, p.y + 1.75, p.z);
  }

  playerAnchor() {
    const c = this.character;
    return c.group.visible ? this.toScreen(c.x, c.group.position.y + 1.75, c.z) : null;
  }

  // ---- Input ----------------------------------------------------------------------------------

  /**
   * Lanterns out in the world: one on each of the bridge's four stone pillars (the downstream one at
   * each end also casts light), and the stake lanterns by the benches and the garden field.
   */
  private lanternSpots(): LanternSpot[] {
    const spots: LanternSpot[] = [];
    for (const b of this.props.instances.filter((p) => p.model === 'bridge')) {
      const hx = (BRIDGE.length / 2 - 2) / 16; // pillar centres, 2 voxels in from each end
      const hz = (BRIDGE.width / 2 - 1.5) / 16;
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          spots.push({ x: b.x + sx * hx, y: b.y + BRIDGE_PILLAR_TOP / 16, z: b.z + sz * hz, kind: 'pillar', light: sz === 1 });
    }
    for (const l of GROUND_LANTERNS) spots.push({ x: l.x, y: this.terrain.heightAt(l.x, l.z), z: l.z, kind: 'stake', light: l.light });
    return spots;
  }

  /** A click on a station walks to it; anywhere else walks to that ground point. */
  private onTap(clientX: number, clientY: number) {
    if (this.inputLocked || this.photo) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.iso.camera);
    if (this.inside) return this.onTapInside();
    if (this.inHouse) return this.onTapHouse();
    if (this.atLake) return this.onTapLake();
    const hit = this.raycaster.intersectObjects(
      [...this.bird.pickables, ...this.wildlife.pickables, ...this.guest.pickables, ...this.otter.pickables, ...this.stations.pickables, ...this.greenhouse.pickables, ...this.pickables],
      true,
    ).find((h) => h.object.visible);
    if (!hit) return;
    // The greenhouse: go in and tend the pots once it's built; before that, go and build it. From
    // inside it, clicks pass through to the floor so the player can walk about.
    if (hit.object.userData.greenhouse && !this.greenhouse.contains(this.character.x, this.character.z)) {
      if (this.greenhouse.phase !== 'done') this.goBuildGreenhouse();
      else if (this.goTo('greenhouse')) this.events.onWalk?.();
      return;
    }
    if (hit.object.userData.bird) {
      if (this.goToBird()) this.events.onWalk?.();
      return;
    }
    if (hit.object.userData.wildlife) {
      if (this.goToWildlife()) this.events.onWalk?.();
      return;
    }
    if (hit.object.userData.guest) {
      if (this.goToGuest()) this.events.onWalk?.();
      return;
    }
    if (hit.object.userData.otter) {
      if (this.goToOtter()) this.events.onWalk?.();
      return;
    }
    const stationId = hit.object.userData.stationId as string | undefined;
    if (stationId) {
      if (this.goTo(stationId)) this.events.onWalk?.();
      return;
    }
    if (this.blockedByGate(hit.point.x)) return;
    this.stopTask();
    if (!this.walkPath([hit.point.x, hit.point.z])) return;
    this.pending = null;
    this.notHeading();
    this.events.onWalk?.();
  }

  /** Clicks inside the cabin: walk on this floor, or head for the stairs to reach the other one. */
  private onTapInside() {
    const hit = this.raycaster.intersectObjects([...this.guestInside.pickables, ...this.interior.pickables], false)[0];
    if (!hit) return;
    // A guest staying the night: a word with them, wherever the player is.
    if (hit.object.userData.guest) {
      this.events.onArrive?.('guestChat');
      return;
    }
    const floor = hit.object.userData.floor as 0 | 1;
    if (floor !== this.floor) {
      if (this.goTo(this.floor === 0 ? 'stairsUp' : 'stairsDown')) this.events.onWalk?.();
      return;
    }
    this.stopTask();
    if (!this.walkPath([hit.point.x, hit.point.z])) return;
    this.pending = null;
    this.events.onWalk?.();
  }

  get isInside() {
    return this.inside;
  }

  // ---- The canoe and the lake -----------------------------------------------------------------

  /** In the cabin or at the lake: anywhere but out in the valley. */
  private get away() {
    return this.inside || this.atLake;
  }

  /** Which place the player is in, as stations name it. */
  private get areaHere(): 'valley' | 'inside' | 'lake' | 'house' {
    return this.inside ? 'inside' : this.inHouse ? 'house' : this.atLake ? 'lake' : 'valley';
  }

  get isAtLake() {
    return this.atLake;
  }

  /** The canoe is built: it's tied up at the valley's jetty (shown while the player's in the valley). */
  setCanoeBuilt(on: boolean) {
    this.canoeBuilt = on;
    this.valleyCanoe.visible = on && !this.trip;
  }

  /** The lake area, built the first time it's needed (behind the trip's fade). */
  /**
   * Starts making the lake: the spire house's meshes on a worker straight away, and the rest a step
   * at a time when `stepLake` is called (on the trip there, while the screen is dark).
   */
  private startLakeLoad() {
    if (this.lake) return null;
    if (!this.lakeLoad) {
      const lake = new LakeArea(this.lakeMaterials);
      const load: LakeLoad = { lake, steps: lake.build(() => load.house), house: null };
      this.lakeLoad = load;
      const t0 = performance.now();
      void requestSpireHouseMeshes().then((m) => {
        load.house ??= m;
        console.info(`[house] meshes ready after ${Math.round(performance.now() - t0)} ms`);
      });
    }
    return this.lakeLoad;
  }

  /** One step of making the lake; true once it's finished. */
  private stepLake() {
    const load = this.startLakeLoad();
    if (!load) return true;
    const t0 = performance.now();
    const r = load.steps.next();
    if (r.value) console.info(`[lake] ${r.value} in ${Math.round(performance.now() - t0)} ms`);
    if (!r.done) return false;
    this.finishLake(load.lake);
    return true;
  }

  /** The lake, made right now if it isn't yet (all at once, so only where a pause doesn't show). */
  private ensureLake() {
    if (!this.lake) {
      const load = this.startLakeLoad()!;
      load.house ??= buildSpireHouseMeshes();
      while (!load.steps.next().done);
      this.finishLake(load.lake);
    }
    return this.lake!;
  }

  /** The lake is made: into the scene, with the spire house's building site carrying on from the save. */
  private finishLake(lake: LakeArea) {
    this.lakeLoad = null;
    this.lake = lake;
    this.scene.add(lake.group);
    const house = lake.spireHouse;
    this.houseSite = new BuildSite(house, SPIRE_HOUSE.workSpot, {
      pay: (i) => this.events.paySpireHouseStage?.(i) ?? false,
      report: (s) => this.events.onSpireHouseBuild?.(s),
    });
    const hs = this.houseSave;
    if (hs) {
      house.restore(hs.phase, hs.stageIndex, hs.stageT);
      this.houseSite.paidStage = hs.paidStage;
    }
  }

  /**
   * Paddles off to the other area: from the valley's jetty down the river to the lake, or from the
   * river mouth at the lake back up to the valley. Input is locked until the canoe lands.
   */
  startTrip(to: 'lake' | 'valley') {
    if (this.trip || this.inside || this.inHouse || (to === 'lake') === this.atLake) return false;
    if (to === 'lake' && !this.canoeBuilt) return false;
    this.stopTask();
    this.pending = null;
    this.character.stop();
    this.inputLocked = true;
    this.marker.group.visible = false;
    let leave: Route;
    if (to === 'lake') {
      // The first time, the lake's spire house starts being made now, on a worker, while the canoe drifts.
      this.startLakeLoad();
      // Down the valley's river from the jetty, past the edge of the woods.
      this.otter.park(stationById(VALLEY_JETTY.id)!.spot);
      this.valleyCanoe.visible = false;
      const [bx, bz] = berthOf(VALLEY_JETTY);
      const pts: [number, number][] = [[bx, bz]];
      for (let z = bz + 1; z <= TRIP.valleyExitZ; z += 1) pts.push([this.terrain.streamXAt(z), z]);
      leave = route(pts, TRIP.floatSeconds);
    } else {
      // Up the lake's river from wherever the canoe is, into the trees.
      const t = this.ensureLake().terrain;
      const pts: [number, number][] = [[this.character.x, this.character.z]];
      for (let z = Math.floor(this.character.z); z >= TRIP.lakeEntryZ; z -= 1) pts.push([t.streamXAt(z), z]);
      leave = route(pts, TRIP.floatSeconds * 0.75);
    }
    this.character.setRiding(true);
    this.trip = { to, phase: 'leave', t: 0, leave, arrive: null, faded: false, swapped: false, settle: 0, loading: false };
    this.events.onRiding?.(true, null);
    return true;
  }

  private updateTrip(dt: number) {
    const trip = this.trip;
    if (!trip) return;
    if (trip.phase === 'load') {
      this.loadTrip(trip);
      return;
    }
    trip.t += dt;
    const r = trip.phase === 'leave' ? trip.leave : trip.arrive!;
    const u = trip.t / r.seconds;
    // Drift gently: ease in as the canoe pushes off, and out as it comes in to land.
    const eased = trip.phase === 'leave' ? u * u * (1.6 - 0.6 * u) : 1 - (1 - u) * (1 - u);
    const p = along(r, eased);
    const t = this.atLake && this.lake ? this.lake.terrain : this.terrain;
    this.character.pose(p.x, t.waterHeightAt(p.x, p.z) - 0.03, p.z, p.yaw, u < 1);
    this.iso.focus(p.x, p.z);
    if (trip.phase === 'leave') {
      if (!trip.faded && trip.t >= r.seconds - TRIP.fadeMs / 1000) {
        trip.faded = true;
        this.events.onTrip?.('fade', trip.to);
      }
      if (u < 1) return;
      trip.phase = 'load';
      return;
    }
    if (u < 1) return;
    // Landed: step out onto the jetty.
    this.trip = null;
    this.character.setRiding(false);
    const jettyId = trip.to === 'lake' ? LAKE_JETTIES[0].id : VALLEY_JETTY.id;
    const spot = stationById(jettyId)!.spot;
    this.character.place(...this.nav.snap(spot[0], spot[1]));
    this.character.face(spot[0] - (trip.to === 'lake' ? 1 : 0), spot[1] + (trip.to === 'lake' ? 0 : -1));
    if (trip.to === 'lake') {
      this.lake?.moor(jettyId);
      this.events.onRiding?.(false, jettyId);
    } else {
      this.valleyCanoe.visible = this.canoeBuilt;
      this.otter.resume();
      this.events.onRiding?.(false, null);
    }
    this.inputLocked = false;
    this.events.onTrip?.('done', trip.to);
  }

  /**
   * The dark part of the trip: the first time to the lake, it's made a step a frame (a notice comes
   * up while that takes a moment); then it's swapped in and a few frames of it are drawn while the
   * screen is still dark, so its meshes upload and shaders compile before anyone sees it.
   */
  private loadTrip(trip: Trip) {
    if (trip.to === 'lake' && !this.lake) {
      if (!trip.loading) {
        trip.loading = true;
        this.events.onTrip?.('loading', trip.to);
      }
      this.stepLake();
      return;
    }
    if (!trip.swapped) {
      this.swapArea(trip.to === 'lake');
      trip.swapped = true;
      trip.arrive = this.arrivalRoute(trip.to);
      const start = along(trip.arrive, 0);
      const t = trip.to === 'lake' ? this.lake!.terrain : this.terrain;
      this.character.pose(start.x, t.waterHeightAt(start.x, start.z) - 0.03, start.z, start.yaw, true);
      this.iso.focus(start.x, start.z);
      this.renderer.compile(this.scene, this.iso.camera);
      return;
    }
    if (++trip.settle < SETTLE_FRAMES) return;
    trip.phase = 'arrive';
    trip.t = 0;
    this.events.onTrip?.('clear', trip.to);
  }

  /** The way in at the other end: down the lake's river to the market jetty, or up the valley's river to its jetty. */
  private arrivalRoute(to: 'lake' | 'valley'): Route {
    if (to === 'lake') {
      const t = this.lake!.terrain;
      const pts: [number, number][] = [];
      for (let z = TRIP.lakeEntryZ; z <= TRIP.lakeDockApproachZ; z += 1) pts.push([t.streamXAt(z), z]);
      pts.push(berthOf(LAKE_JETTIES[0]));
      return route(pts, TRIP.arriveSeconds + 2.5);
    }
    const pts: [number, number][] = [];
    for (let z = TRIP.valleyExitZ; z > VALLEY_JETTY.z + 1; z -= 1) pts.push([this.terrain.streamXAt(z), z]);
    pts.push(berthOf(VALLEY_JETTY));
    return route(pts, TRIP.arriveSeconds);
  }

  /** Shows the lake in place of the valley (or back), with its ground to walk on and the camera on it. */
  private swapArea(toLake: boolean) {
    const lake = toLake ? this.ensureLake() : this.lake;
    this.atLake = toLake;
    this.outside.visible = !toLake;
    if (lake) lake.group.visible = toLake;
    this.nav = toLake ? lake!.nav : this.navOutside;
    this.character.setNav(this.nav);
    this.dayNight.setShadowExtent(19);
    this.events.onArea?.(false, 0, toLake ? 'lake' : 'valley');
  }

  /** Gets into the canoe tied up at this lake jetty: the player now paddles on the open water. */
  board(jettyId: string) {
    const lake = this.lake;
    if (!this.atLake || !lake || this.character.inCanoe || lake.canoeAt !== jettyId) return false;
    const berth = lake.berth(jettyId);
    if (!berth) return false;
    this.stopTask();
    lake.moor(null);
    this.character.setRiding(true);
    this.nav = lake.waterNav;
    this.character.setNav(this.nav);
    this.character.place(berth[0], berth[1]);
    this.events.onRiding?.(true, null);
    return true;
  }

  /** Steps out of the canoe onto this lake jetty, and ties it up there. */
  land(jettyId: string) {
    const lake = this.lake;
    const def = stationById(jettyId);
    if (!this.atLake || !lake || !this.character.inCanoe || !def) return false;
    this.character.setRiding(false);
    this.nav = lake.nav;
    this.character.setNav(this.nav);
    this.character.place(...this.nav.snap(def.spot[0], def.spot[1]));
    lake.moor(jettyId);
    this.events.onRiding?.(false, jettyId);
    return true;
  }

  /** Paddles to a jetty, to land there. */
  private paddleToBerth(jettyId: string) {
    const berth = this.lake?.berth(jettyId);
    if (!berth || !this.walkPath(berth)) return false;
    this.pending = `land:${jettyId}`;
    return true;
  }

  /** Where the canoe is tied up at the lake (or null while paddling or away from the lake). */
  get canoeJetty() {
    return this.atLake && !this.character.inCanoe ? (this.lake?.canoeAt ?? null) : null;
  }

  /** The nearest lake jetty to the player (for slot 4 while paddling). */
  nearestJetty() {
    let best: string | null = null;
    let d = Infinity;
    for (const j of LAKE_JETTIES) {
      const [x, z] = berthOf(j);
      const dd = Math.hypot(this.character.x - x, this.character.z - z);
      if (dd < d) {
        d = dd;
        best = j.id;
      }
    }
    return best;
  }

  /** Paddles to the nearest jetty and lands there (slot 4 while in the canoe). */
  paddleToNearestJetty() {
    const id = this.nearestJetty();
    return !!id && this.goTo(id);
  }

  /** Where the "paddle home" marker floats over the river mouth, while paddling at the lake. */
  mouthAnchor() {
    if (!this.atLake || !this.lake || !this.character.inCanoe || this.trip) return null;
    return this.toScreen(RIVER_MOUTH.x, this.lake.terrain.waterHeightAt(RIVER_MOUTH.x, RIVER_MOUTH.z) + 0.8, RIVER_MOUTH.z);
  }

  /** Paddles into the river mouth, which starts the trip home. */
  paddleHome() {
    if (!this.atLake || !this.lake || !this.character.inCanoe || this.inputLocked) return false;
    this.pending = null;
    return this.walkPath(this.lake.waterNav.snap(RIVER_MOUTH.x, RIVER_MOUTH.z));
  }

  /** Clicks at the lake: on foot, walk (or go to a stall, a jetty or the canoe); in the canoe, paddle there. */
  private onTapLake() {
    const lake = this.lake;
    if (!lake) return;
    const hit = this.raycaster.intersectObjects(lake.pickables, true).find((h) => h.object.visible);
    if (!hit) return;
    const stationId = hit.object.userData.stationId as string | undefined;
    if (hit.object.userData.canoe) {
      if (this.goTo(lake.canoeAt)) this.events.onWalk?.();
      return;
    }
    // The spire house: go and build it, or in through the front door once it's rebuilt.
    if (hit.object.userData.spireHouse && !this.character.inCanoe) {
      if (lake.spireHouse.phase !== 'done') {
        this.goBuildSpireHouse();
        this.events.onWalk?.();
      } else if (this.goTo('spireHouse:door')) this.events.onWalk?.();
      return;
    }
    if (stationId) {
      if (this.goTo(stationId)) this.events.onWalk?.();
      return;
    }
    this.stopTask();
    if (!this.walkPath(this.nav.snap(hit.point.x, hit.point.z))) return;
    this.pending = null;
    this.events.onWalk?.();
  }

  /** Steps through the front door into the cabin's cutaway interior. */
  enterInterior() {
    if (this.inside || this.cabin.phase !== 'done') return;
    this.stopTask();
    this.outsideView = { x: this.iso.target.x, z: this.iso.target.z, zoom: this.iso.zoomLevel };
    this.inside = true;
    this.outside.visible = false;
    this.interior.group.visible = true;
    this.dayNight.indoor = true;
    // Concentrate the shadow map on the cabin for crisp, blocky shadows (a little wider with the wing).
    this.dayNight.setShadowExtent(this.interior.expanded ? 13 : 9);
    this.otter.park(CABIN_DOOR_SPOT);
    // The room is roomy: pull back far enough to take it all in.
    this.iso.setZoom(1.5);
    this.setFloor(0, INTERIOR_SPOTS.door);
    this.character.face(INTERIOR_SPOTS.door.x, 0);
  }

  /** Back out through the front door onto the porch steps. */
  exitInterior() {
    if (!this.inside) return;
    this.stopTask();
    this.inside = false;
    this.floor = 0;
    this.outside.visible = true;
    this.interior.group.visible = false;
    this.dayNight.indoor = false;
    this.dayNight.setShadowExtent(19);
    this.otter.resume();
    this.nav = this.navOutside;
    this.character.setNav(this.nav);
    const [x, z] = this.nav.snap(CABIN_DOOR_SPOT[0], CABIN_DOOR_SPOT[1]);
    this.character.place(x, z);
    this.character.face(x, z + 1);
    const v = this.outsideView;
    this.iso.focus(v?.x ?? x - 2, v?.z ?? z);
    this.iso.setZoom(v?.zoom ?? 1);
    this.events.onArea?.(false, 0, 'valley');
  }

  /** Puts the player on a cabin floor (via the stairs, or coming in the door). */
  setFloor(floor: 0 | 1, at: { x: number; z: number } = floor === 1 ? INTERIOR_SPOTS.stairsTop : INTERIOR_SPOTS.stairsBottom) {
    if (!this.inside) return;
    this.floor = floor;
    this.nav = this.interior.navs[floor];
    this.character.setNav(this.nav);
    const [x, z] = this.nav.snap(at.x, at.z);
    this.character.place(x, z);
    this.inWing = false;
    this.focusRoom();
    this.events.onArea?.(true, floor, 'valley');
  }

  // ---- The spire house's rooms ------------------------------------------------------------------

  /** The house's rooms, made the first time they're needed. */
  private ensureHouseRooms() {
    if (!this.houseRooms) {
      this.houseRooms = new HouseInterior(this.lakeMaterials.voxel);
      this.houseRooms.setDecor(this.houseDecor);
      this.scene.add(this.houseRooms.group);
    }
    return this.houseRooms;
  }

  /** Plants placed in the spire house (shown once its rooms are made). */
  setHouseDecor(decor: (SpeciesId | null)[]) {
    this.houseDecor = decor;
    this.houseRooms?.setDecor(decor);
  }

  get isInHouse() {
    return this.inHouse;
  }

  /** Through the spire house's front door, into its cutaway rooms (once it's rebuilt). */
  enterHouse() {
    const lake = this.lake;
    if (!this.atLake || !lake || this.inHouse || this.inside || lake.spireHouse.phase !== 'done') return;
    this.stopTask();
    const rooms = this.ensureHouseRooms();
    this.outsideView = { x: this.iso.target.x, z: this.iso.target.z, zoom: this.iso.zoomLevel };
    this.inHouse = true;
    lake.group.visible = false;
    rooms.group.visible = true;
    this.dayNight.indoor = true;
    this.dayNight.setShadowExtent(11);
    this.iso.setZoom(1.5);
    this.houseRoom = '';
    this.setHouseFloor(0, HOUSE_DOOR_SPOT);
    this.character.face(HOUSE_DOOR_SPOT.x, 0);
  }

  /** Back out through the front door onto the spire house's steps. */
  exitHouse() {
    if (!this.inHouse) return;
    this.leaveHouse();
    const lake = this.lake!;
    this.nav = lake.nav;
    this.character.setNav(this.nav);
    const [x, z] = this.nav.snap(SPIRE_HOUSE.workSpot.x, SPIRE_HOUSE.workSpot.z);
    this.character.place(x, z);
    this.character.face(x + 1, z);
    const v = this.outsideView;
    this.iso.focus(v?.x ?? x - 1, v?.z ?? z);
    this.iso.setZoom(v?.zoom ?? 1);
    this.events.onArea?.(false, 0, 'lake');
  }

  /** Takes the rooms away and puts the lake back (the player is placed by the caller). */
  private leaveHouse() {
    this.stopTask();
    this.inHouse = false;
    this.floor = 0;
    if (this.lake) this.lake.group.visible = this.atLake;
    if (this.houseRooms) this.houseRooms.group.visible = false;
    this.dayNight.indoor = false;
    this.dayNight.setShadowExtent(19);
  }

  /** Puts the player on a floor of the spire house (up or down a stair, or coming in the door). */
  setHouseFloor(floor: HouseFloor, at?: { x: number; z: number }) {
    const rooms = this.houseRooms;
    if (!this.inHouse || !rooms) return;
    if (!at) {
      // Arriving by a stair: at its top going up, at its foot going down.
      const up = HOUSE_STAIRS.find((s) => s.from + 1 === floor);
      const down = HOUSE_STAIRS.find((s) => s.from === floor);
      at = floor > this.floor && up ? up.top : (down?.bottom ?? up!.top);
    }
    this.floor = floor;
    this.nav = rooms.navs[floor];
    this.character.setNav(this.nav);
    const [x, z] = this.nav.snap(at.x, at.z);
    this.character.place(x, z);
    rooms.setFloor(floor);
    this.houseRoom = '';
    this.followHouseRoom();
    this.events.onArea?.(true, floor, 'lake');
  }

  /** Indoors in the spire house: the camera moves to the room the player walks into. */
  private followHouseRoom() {
    const rooms = this.houseRooms;
    if (!rooms) return;
    const f = this.floor as HouseFloor;
    const room = houseRoomAt(f, this.character.x, this.character.z);
    // In a doorway: keep looking at the room they came from.
    if (!room) return;
    const key = `${f}:${room.id}`;
    if (key === this.houseRoom) return;
    this.houseRoom = key;
    const p = rooms.focusPoint(f, this.character.x, this.character.z);
    this.iso.focus(p.x, p.z);
  }

  /** Clicks in the spire house: walk on this floor (floors above are hidden, so it's always this one). */
  private onTapHouse() {
    const rooms = this.houseRooms;
    if (!rooms) return;
    const hit = this.raycaster.intersectObjects(rooms.pickables, false).find((h) => h.object.visible && h.object.parent?.visible);
    if (!hit) return;
    const floor = hit.object.userData.floor as HouseFloor;
    if (floor !== this.floor) {
      // A floor below, seen down a stairwell: head for the stair down.
      const s = HOUSE_STAIRS.find((st) => st.from + 1 === this.floor);
      if (s && floor < this.floor && this.goTo(`houseStairs:${this.floor}:${s.from}`)) this.events.onWalk?.();
      return;
    }
    this.stopTask();
    if (!this.walkPath(this.nav.snap(hit.point.x, hit.point.z))) return;
    this.pending = null;
    this.events.onWalk?.();
  }

  /** Where the spire house's build prompt floats: over the porch, higher as the house goes up. */
  spireHouseAnchor() {
    const house = this.lake?.spireHouse;
    if (!house || !this.atLake || this.inHouse || this.trip) return null;
    const [x, z] = spireToWorld(-0.4, 5.5);
    // In model units: over the ruins, then rising with the walls.
    const lift = house.phase === 'plot' ? 5.6 : 6.4 + Math.min(house.stageIndex, 6) * 1.8;
    return this.toScreen(x, house.group.position.y + lift * SPIRE_HOUSE.scale, z);
  }

  /** The player is in the wing the cabin upgrade adds (the camera looks at it instead of the main room). */
  private inWing = false;

  /** Points the indoor camera at the room the player is in: the main room, or the wing. */
  private focusRoom() {
    this.iso.focus(this.inWing ? -6.6 : 0.3, this.floor === 1 ? -1.4 : 0.2);
  }

  /** Indoors with the wing built: the camera moves over when the player walks through a doorway. */
  private followIntoWing() {
    if (!this.interior.expanded) return;
    const inWing = this.character.x < INTERIOR.minX - INTERIOR.wallThickness / 2;
    if (inWing === this.inWing) return;
    this.inWing = inWing;
    this.focusRoom();
  }

  /**
   * Builds the cabin's wing once the cabin upgrade is done (and on loading a game where it is). If
   * the player is indoors, they move onto the new, larger floor plan where they stand.
   */
  setInteriorExpanded(on: boolean) {
    if (!this.interior.setExpanded(on) || !this.inside) return;
    this.dayNight.setShadowExtent(13);
    this.nav = this.interior.navs[this.floor as 0 | 1];
    this.character.setNav(this.nav);
    const [x, z] = this.nav.snap(this.character.x, this.character.z);
    this.character.place(x, z);
  }

  /** Sleeps until `wakeHour` (the next time the clock reaches it); returns the hours slept. */
  sleepUntil(wakeHour: number) {
    const hours = (wakeHour - this.dayNight.hour + 24) % 24 || 24;
    this.stopTask();
    this.character.stop();
    this.dayNight.advance(hours);
    this.events.onHour?.(this.dayNight.hour, this.dayNight.day, this.dayNight.elapsed);
    return hours;
  }

  setHour(h: number) {
    if (this.photo) return this.setPhotoHour(h);
    this.dayNight.setHour(h);
    this.events.onHour?.(this.dayNight.hour, this.dayNight.day, this.dayNight.elapsed);
  }

  setSpeed(hoursPerSec: number) {
    if (hoursPerSec > 0) this.dayNight.speed = hoursPerSec;
    // In photo mode the clock stays stopped; the new speed applies when it ends.
    if (this.photo) this.photo.paused = hoursPerSec === 0;
    else this.dayNight.paused = hoursPerSec === 0;
  }

  // ---- Photo mode -----------------------------------------------------------------------------

  /** The real clock and weather while photo mode shows a pretend time and season; null outside it. */
  private photo: { hour: number; day: number; paused: boolean; weather: WeatherSave } | null = null;

  get inPhotoMode() {
    return this.photo !== null;
  }

  /**
   * Photo mode: the clock stops, the camera turns, tilts and zooms freely, and the time of day and
   * season can be changed for the picture only. Nothing grows, arrives or is recorded meanwhile, and
   * saves keep the real clock. Clicks on the world do nothing.
   */
  enterPhoto() {
    if (this.photo) return;
    const dn = this.dayNight;
    this.photo = { hour: dn.hour, day: dn.day, paused: dn.paused, weather: this.weather.snapshot() };
    dn.paused = true;
    this.stopTask();
    this.character.stop();
    this.pending = null;
    this.iso.setFree(true);
  }

  /** Back to the real time, season and weather, and the usual camera. */
  exitPhoto() {
    const p = this.photo;
    if (!p) return;
    const dn = this.dayNight;
    dn.day = p.day;
    dn.setHour(p.hour);
    this.weather.restore(p.weather, dn.elapsed, p.day);
    dn.paused = p.paused;
    this.photo = null;
    this.iso.setFree(false);
  }

  /** The pretend time of day and season (or the real ones, before any change). */
  get photoMoment() {
    return { hour: this.dayNight.hour, season: seasonOf(this.dayNight.day) };
  }

  /** The real time of day and season while in photo mode (to go back to them). */
  get photoReal() {
    return this.photo ? { hour: this.photo.hour, season: seasonOf(this.photo.day) } : null;
  }

  setPhotoHour(h: number) {
    if (this.photo) this.dayNight.setHour(h);
  }

  /**
   * Shows another season: its third day, so its colours have fully blended in, with its likeliest
   * weather settled at once. The real season comes back with the real day and weather.
   */
  setPhotoSeason(season: Season) {
    const p = this.photo;
    if (!p) return;
    const dn = this.dayNight;
    if (season === seasonOf(p.day)) {
      dn.day = p.day;
      this.weather.restore(p.weather, dn.elapsed, dn.day);
      return;
    }
    dn.day = firstDayOf(season, p.day) + 2;
    const kind = (Object.entries(SEASONS[season].weather) as [WeatherKind, number][]).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    const winter = season === 'Winter';
    this.weather.restore(
      { kind, from: kind, since: dn.elapsed - 2, until: dn.elapsed + 48, snow: winter ? 0.6 : 0, wet: WEATHER[kind].rain },
      dn.elapsed,
      dn.day,
    );
  }

  /**
   * Renders the view at up to `longEdge` pixels on its longer side (4K by default, less if the GPU
   * can't), and returns it as a PNG. The HUD is HTML, so the picture is only the scene.
   */
  capturePhoto(longEdge = 3840): Promise<Blob | null> {
    const el = this.renderer.domElement;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const edge = Math.min(longEdge, this.renderer.capabilities.maxTextureSize);
    const before = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(edge / Math.max(1, w, h));
    this.resize();
    this.updateDetail();
    this.renderer.info.reset();
    this.composer.render(0);
    return new Promise((resolve) => {
      // The canvas is copied at once (before it's resized back); only the encoding is async.
      el.toBlob((blob) => resolve(blob), 'image/png');
      this.renderer.setPixelRatio(before);
      this.resize();
    });
  }

  /** Simple scene stats for the perf budget check. */
  info() {
    const r = this.renderer.info.render;
    return { calls: r.calls, triangles: r.triangles };
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.iso.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    });
    this.outline.dispose();
    this.bloom.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    // Hand the context back now: phones allow only a few at once, and leaked ones can block the next.
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.debug.dispose();
  }
}
