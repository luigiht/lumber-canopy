import { create } from 'zustand';
import type { Engine } from '@/engine/Engine';
import type { Account } from '@/services/account';
import type { SpeciesId, Pot } from './plants';
import type { ToolId } from './tools';
import { newGameState, type BirdSave, type CabinUpgradeSave, type FieldSave, type GreenhouseSave, type SpireHouseSave, type GrowthClocks, type NodeState, type Stats, type SaveState, type WildlifeSave, type CanoeState, type GuestSave } from './save';
import type { WildlifeId } from '@/config/wildlife';
import type { WeatherKind } from '@/config/seasons';
import type { OtterSave } from './otter';
import type { JournalSave } from './journal';

export interface BuildState {
  phase: 'plot' | 'building' | 'done';
  stageName: string;
  stageNumber: number;
  stageCount: number;
  progress: number;
  /** Building but the player isn't on site. */
  paused: boolean;
  /** The player is walking to the site to build. */
  heading: boolean;
  /** On site but missing the materials for the next stage. */
  waiting: boolean;
  /** The current stage's materials have been used (paid). */
  stagePaid: boolean;
  /** The player is standing at the work spot. */
  onSite: boolean;
}

/** Which screen is showing: onboarding steps, or the game itself. */
export type Screen =
  | 'loading'
  | 'start'
  | 'signup'
  | 'signin'
  | 'forgot'
  | 'confirm'
  | 'goal'
  | 'welcome'
  | 'playing';

export type Panel =
  | 'inventory'
  | 'plants'
  | 'potting'
  | 'workbench'
  | 'delivery'
  | 'place'
  | 'otter'
  | 'otterName'
  | 'journal'
  | 'bird'
  | 'bed'
  | 'field'
  | 'greenhouse'
  | 'wildlife'
  | 'market'
  | 'guest'
  | 'guestNote'
  | null;

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'good' | 'rare' | 'warn';
}

export interface FishingState {
  phase: 'waiting' | 'bite' | 'result';
  /** Catch zone on the 0..1 bar. */
  zoneStart: number;
  zoneWidth: number;
  result?: { ok: boolean; text: string };
  /** performance.now() until the next cast is allowed. */
  readyAt: number;
}

/** Progress the player keeps between sessions (mirrors SaveState minus what the engine owns). */
export interface Progress {
  inventory: Record<string, number>;
  coins: number;
  tools: Record<ToolId, number>;
  selectedTool: ToolId;
  pots: Pot[];
  nextPotId: number;
  decor: (SpeciesId | null)[];
  rocks: NodeState[];
  compost: NodeState;
  compostLevel: number;
  seedTrees: { readyAt: number }[];
  growth: GrowthClocks;
  field: FieldSave;
  greenhouse: GreenhouseSave;
  spireHouse: SpireHouseSave;
  cabinUpgrade: CabinUpgradeSave;
  arrived: boolean;
  tutorial: { done: boolean; step: number };
  stats: Stats;
  otter: OtterSave;
  bird: BirdSave;
  wildlife: WildlifeSave;
  guests: GuestSave;
  canoe: CanoeState;
  journal: JournalSave;
}

export interface Display {
  brightness: number;
  textScale: number;
}

interface GameState extends Progress {
  build: BuildState;
  /** The greenhouse's build, as the engine reports it. */
  greenhouseBuild: BuildState;
  /** The spire house's rebuild, as the engine reports it. */
  spireHouseBuild: BuildState;
  engine: Engine | null;
  ready: boolean;
  hour: number;
  day: number;
  /** In-game hours played (drives plant growth and refills). */
  elapsed: number;
  speedIndex: number;
  quarter: number;
  settingsOpen: boolean;
  /** UI hidden for screenshots (H). */
  uiHidden: boolean;
  /** Photo mode: the clock stops and the camera, time of day and season are free for a picture. */
  photo: boolean;

  screen: Screen;
  account: Account | null;
  /** What the player asked us to call them. */
  playerName: string;
  /** The save loaded at sign-in, shown on the welcome-back summary before play starts. */
  loaded: SaveState | null;
  /** Signed up but waiting on email confirmation: playing, saved in this browser for now. */
  pendingEmail: string | null;
  /** 'offline': no connection, so saves wait in this browser and sync once it's back. */
  saving: 'idle' | 'saving' | 'error' | 'offline';
  /** The latest save that landed, and where: the online account (any device) or only this browser. */
  lastSave: { at: string; where: 'account' | 'browser' } | null;
  /** A newer save made on another device; saving pauses until the player picks one. */
  newerSave: SaveState | null;
  panel: Panel;
  /** Indoors (the cabin, or the spire house when `area` is 'lake'), and on which floor. */
  inside: boolean;
  /** Where the player is: the valley (with the cabin), or the lake down the river. */
  area: 'valley' | 'lake';
  /** In the canoe, including trips between the valley and lake. */
  riding: boolean;
  /** The canoe trip's fade: going dark, coming back, or none. */
  trip: { phase: 'fading' | 'clearing'; to: 'lake' | 'valley'; /** The lake is being made (the first trip there). */ loading?: boolean } | null;
  /** Which lake jetty the canoe is tied up at (while the player's ashore there). */
  canoeAt: string;
  /** Which stall the market panel opens on. */
  marketStall: 'plants' | 'goods';
  floor: 0 | 1 | 2;
  /** The plant spot the 'place' panel is for. */
  placeSlot: number | null;
  /** Which set of spots `placeSlot` is in: the cabin's or the spire house's. */
  placeIn: 'cabin' | 'house';
  /** The otter is off diving for a find. */
  otterBusy: boolean;
  /** performance.now() when the otter last celebrated (hearts pop above it). */
  otterCheer: number;
  /** The name panel opened from the best-friend celebration (asks first, then shows the form). */
  renameOffer: boolean;
  /** Where the name panel goes back to when it closes (the otter's panel or the journal). */
  nameReturn: Panel;
  /** A bird is perched near the cabin. */
  birdHere: boolean;
  /** The bird has been fed and is off fetching a gift. */
  birdBusy: boolean;
  /** The seasonal visitor waiting to be fed, if any. */
  wildlifeHere: WildlifeId | null;
  /** The visitor has been fed and is eating (its gift is on the way). */
  wildlifeBusy: boolean;
  /** Sleeping: fading to black, or waking up (fading back in). */
  sleep: 'falling' | 'waking' | null;
  toasts: Toast[];
  fishing: FishingState | null;
  display: Display;
  /** The weather right now (mirrors the engine, for the HUD). */
  weather: WeatherKind;
}

export const SPEEDS = [
  { label: 'II', hoursPerSec: 0 },
  { label: '1×', hoursPerSec: 24 / 600 },
  { label: '20×', hoursPerSec: (24 / 600) * 20 },
  { label: '120×', hoursPerSec: (24 / 600) * 120 },
] as const;

export function progressOf(save: SaveState): Progress {
  const { inventory, coins, tools, selectedTool, pots, nextPotId, decor, rocks, compost, compostLevel, seedTrees, growth, field, greenhouse, spireHouse, cabinUpgrade, arrived, tutorial, stats, otter, bird, wildlife, guests, canoe, journal } =
    save;
  return { inventory, coins, tools, selectedTool, pots, nextPotId, decor, rocks, compost, compostLevel, seedTrees, growth, field, greenhouse, spireHouse, cabinUpgrade, arrived, tutorial, stats, otter, bird, wildlife, guests, canoe, journal };
}

/** A build before the engine's first report. */
/** Build state before the engine first reports one (stageCount 0 marks "nothing reported yet"). */
export const NO_BUILD: BuildState = {
  phase: 'plot',
  stageName: '',
  stageNumber: 1,
  stageCount: 0,
  progress: 0,
  paused: false,
  heading: false,
  waiting: false,
  stagePaid: false,
  onSite: false,
};

export const useGame = create<GameState>(() => ({
  ...progressOf(newGameState()),
  engine: null,
  build: NO_BUILD,
  greenhouseBuild: NO_BUILD,
  spireHouseBuild: NO_BUILD,
  ready: false,
  hour: 8,
  day: 1,
  elapsed: 0,
  speedIndex: 1,
  quarter: 0,
  settingsOpen: false,
  uiHidden: false,
  photo: false,
  screen: 'loading',
  account: null,
  playerName: '',
  loaded: null,
  pendingEmail: null,
  saving: 'idle',
  lastSave: null,
  newerSave: null,
  panel: null,
  area: 'valley',
  riding: false,
  trip: null,
  marketStall: 'plants',
  canoeAt: 'berth:market',
  inside: false,
  floor: 0,
  placeSlot: null,
  placeIn: 'cabin',
  otterBusy: false,
  otterCheer: 0,
  renameOffer: false,
  nameReturn: 'otter',
  birdHere: false,
  birdBusy: false,
  wildlifeHere: null,
  wildlifeBusy: false,
  sleep: null,
  toasts: [],
  fishing: null,
  display: { brightness: 1, textScale: 1 },
  weather: 'clear',
}));
