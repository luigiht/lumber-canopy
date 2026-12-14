import { ROCK_NODE_COUNT, DECOR_SLOTS, SEED_TREE_COUNT } from '@/config/stations';
import { FIELD, FIELD_BEDS } from '@/config/field';
import { GREENHOUSE, GREENHOUSE_CAPACITY } from '@/config/greenhouse';
import { SPIRE_HOUSE } from '@/config/spireHouse';
import { HOUSE_SLOTS } from '@/config/houseInterior';
import { SPECIES_IDS, type Bed, type Pot, type SpeciesId } from './plants';
import type { ToolId } from './tools';
import { MAX_COMPOST_LEVEL, compostStats } from '@/config/compost';
import { CABIN_UPGRADE_HOURS } from '@/config/cabinUpgrade';
import { WILDLIFE, WILDLIFE_IDS, type WildlifeId } from '@/config/wildlife';
import { GUEST_IDS, type GuestId } from '@/config/guests';
import type { WeatherSave } from '@/engine/Weather';
import { OTTER_DEFAULT_NAME, validOtterName, type OtterSave } from './otter';
import { newJournal, normalizeJournal, type JournalSave } from './journal';

/** Rock piles and the compost heap: how much is left and when (elapsed in-game hours) it refills. */
export interface NodeState {
  left: number;
  refillAt: number;
}

export const ROCK_MAX = 6;
export const ROCK_REFILL_HOURS = 8;
/**
 * Growth clocks, in growth-hours: they move with the in-game clock at the season's pace (see
 * config/seasons.ts), so pots, garden beds and seed trees grow faster in spring and slower in winter.
 * Pots' and beds' `plantedAt` and seed trees' `readyAt` are read against these, not `clock.elapsed`.
 */
export interface GrowthClocks {
  pots: number;
  beds: number;
  trees: number;
  /** Pots in the greenhouse: always at the summer pace, whatever the season. */
  greenhouse: number;
}

/** A picked tree has seeds again after this many growth-hours (random in the range). */
export const TREE_REGROW_HOURS = [10, 16] as const;

/** Visiting birds: when (elapsed in-game hours) the next one comes, and when the current one leaves (0 = none here). */
export interface BirdSave {
  nextAt: number;
  leaveAt: number;
}

/** The first bird of a new game comes this many in-game hours in. */
export const FIRST_BIRD_HOURS = 4;

/**
 * Seasonal wildlife: when (elapsed in-game hours) the next visitor comes, when the current one leaves
 * (0 = none here), and which animal it is, so a visit carries on after a reload or a change of season.
 */
export interface WildlifeSave {
  nextAt: number;
  leaveAt: number;
  id: WildlifeId | null;
}

/**
 * Guests (config/guests.ts). Times are `clock.elapsed` hours.
 * - `phase`: nobody's here (`away`), a guest is at the porch asking to stay (`asking`, until
 *   `leaveAt`), or one is staying the night (`staying`, until `departAt`).
 * - `nextAt`: when the next guest may knock; 0 until the cabin upgrade is finished (then the first is scheduled).
 * - `gift`: the thank-you gift waiting on the guest bedroom's chest, and whether it came with a keepsake.
 * - `stays`: how many nights each guest has stayed; `last`: who stayed most recently.
 */
export interface GuestSave {
  nextAt: number;
  phase: 'away' | 'asking' | 'staying';
  id: GuestId | null;
  leaveAt: number;
  departAt: number;
  gift: { from: GuestId; item: string; amount: number; keepsake: boolean } | null;
  stays: Partial<Record<GuestId, number>>;
  last: GuestId | null;
}

/** No guest yet, and none scheduled. */
export const NO_GUESTS: GuestSave = { nextAt: 0, phase: 'away', id: null, leaveAt: 0, departAt: 0, gift: null, stays: {}, last: null };

/** The canoe: not made yet, paid for and half built at the workbench, or built (it's slot 4 of the toolbar). */
export type CanoeState = 'none' | 'paid' | 'built';

/** The garden field: how far it's built (0 = an empty plot) and what grows in each bed. */
export interface FieldSave {
  level: number;
  /** One entry per FIELD_BEDS bed; only the first `fieldBeds(level)` are open. */
  beds: (Bed | null)[];
}

export interface CabinSave {
  phase: 'plot' | 'building' | 'done';
  stageIndex: number;
  stageT: number;
  /** Highest stage whose materials have been paid (-1 = none). */
  paidStage: number;
}

/**
 * The greenhouse project (see config/greenhouse.ts). How far the building itself has got is saved
 * separately, as `greenhouseBuild`, since the engine owns it.
 */
export interface GreenhouseSave {
  /** The workbench's Greenhouse section has been looked at (it shows "New" until then). */
  seen: boolean;
  /** The project has been started at the workbench (the starter components were made). */
  started: boolean;
  /** The player has been to the plot since starting (the marker over it is gone). */
  visited: boolean;
  /** The log pile's logs have been put in the bag. */
  logsBack: boolean;
  /** The day it was finished, or null. */
  builtDay: number | null;
  /** Pots growing on its benches, read against `growth.greenhouse`. */
  pots: Pot[];
}

/**
 * The spire house on the lake's west shore (see config/spireHouse.ts). How far it's rebuilt is
 * saved separately, as `spireHouseBuild`, since the engine owns it.
 */
export interface SpireHouseSave {
  /** The player has been told about the ruins (on their first lake visit). */
  visited: boolean;
  /** The cleared rubble's stone and driftwood have been put in the bag. */
  rubbleBack: boolean;
  /** The day it was finished, or null. */
  builtDay: number | null;
  /** One entry per HOUSE_SLOTS spot. */
  decor: (SpeciesId | null)[];
}

/** The one-time cabin upgrade (see config/cabinUpgrade.ts). Times are `clock.elapsed` hours. */
export interface CabinUpgradeSave {
  /** The workbench's Upgrade cabin tab has been looked at (it shows "New" until then). */
  seen: boolean;
  /** When it was paid for at the workbench, or null. */
  startedAt: number | null;
  /** When the work finishes on its own, or null. */
  readyAt: number | null;
  /** Finished: the interior has its wing. */
  done: boolean;
}

export interface Stats {
  fished: number;
  gathered: number;
  planted: number;
  propagated: number;
  sold: number;
  /** Garden field beds harvested. */
  harvested: number;
}

/** Everything needed to restore a player's game. Stored as JSON (Supabase `progress.state`). */
export interface SaveState {
  version: 1;
  inventory: Record<string, number>;
  coins: number;
  tools: Record<ToolId, number>;
  selectedTool: ToolId;
  pots: Pot[];
  nextPotId: number;
  /** One entry per DECOR_SLOTS slot. */
  decor: (SpeciesId | null)[];
  rocks: NodeState[];
  compost: NodeState;
  /** The compost heap's upgrade level (1..MAX_COMPOST_LEVEL, see config/compost.ts). */
  compostLevel: number;
  /** Per seed tree: the `growth.trees` reading when it has seeds again (0 = has seeds now). */
  seedTrees: { readyAt: number }[];
  growth: GrowthClocks;
  field: FieldSave;
  cabin: CabinSave;
  greenhouse: GreenhouseSave;
  /** How far the greenhouse is built (older saves have none: the log pile is still there). */
  greenhouseBuild: CabinSave;
  /** The spire house by the lake (older saves have none: still in ruins). */
  spireHouse: SpireHouseSave;
  spireHouseBuild: CabinSave;
  /** The cabin upgrade (older saves have none: not started). */
  cabinUpgrade: CabinUpgradeSave;
  clock: { hour: number; day: number; elapsed: number };
  /** Weather and what lies on the ground (older saves have none: the season picks some). */
  weather?: WeatherSave;
  player: { x: number; z: number } | null;
  /** The taxi intro has played. */
  arrived: boolean;
  tutorial: { done: boolean; step: number };
  stats: Stats;
  /** The river otter: seeds fed (friendship comes from this), its name, and whether the best-friend celebration has played (see game/otter.ts). */
  otter: OtterSave;
  bird: BirdSave;
  /** The canoe (older saves have none: not made). */
  canoe: CanoeState;
  /** Seasonal wildlife (older saves have none: the first visitor comes a few hours in). */
  wildlife: WildlifeSave;
  /** Guests at the cabin (older saves have none: nobody's been yet). */
  guests: GuestSave;
  /** The naturalist's journal: what's been discovered and when (see game/journal.ts). */
  journal: JournalSave;
  savedAt: string;
  /** Real time spent playing, in seconds (counted while the game is open and visible). */
  playSeconds?: number;
  /** Which browser or device wrote this save, so a newer save from another one can be noticed. */
  device?: string;
}

export function newGameState(): SaveState {
  return {
    version: 1,
    // Starter kit handed over by the taxi driver.
    // A few seeds too: to plant, or to make friends with the otter by the river.
    inventory: { pot: 2, soil: 2, 'cutting:pothos': 2, 'cutting:spider': 1, 'seed:spider': 2, 'seed:pothos': 1 },
    coins: 5,
    tools: { hammer: 1, rod: 1, pickaxe: 1 },
    selectedTool: 'rod',
    pots: [],
    nextPotId: 1,
    decor: DECOR_SLOTS.map(() => null),
    rocks: Array.from({ length: ROCK_NODE_COUNT }, () => ({ left: ROCK_MAX, refillAt: 0 })),
    compost: { left: compostStats(1).max, refillAt: 0 },
    compostLevel: 1,
    seedTrees: Array.from({ length: SEED_TREE_COUNT }, () => ({ readyAt: 0 })),
    growth: { pots: 0, beds: 0, trees: 0, greenhouse: 0 },
    field: { level: 0, beds: FIELD_BEDS.map(() => null) },
    cabin: { phase: 'plot', stageIndex: 0, stageT: 0, paidStage: -1 },
    greenhouse: { seen: false, started: false, visited: false, logsBack: false, builtDay: null, pots: [] },
    greenhouseBuild: { phase: 'plot', stageIndex: 0, stageT: 0, paidStage: -1 },
    spireHouse: { visited: false, rubbleBack: false, builtDay: null, decor: HOUSE_SLOTS.map(() => null) },
    spireHouseBuild: { phase: 'plot', stageIndex: 0, stageT: 0, paidStage: -1 },
    cabinUpgrade: { seen: false, startedAt: null, readyAt: null, done: false },
    clock: { hour: 8, day: 1, elapsed: 0 },
    player: null,
    arrived: false,
    tutorial: { done: false, step: 0 },
    stats: { fished: 0, gathered: 0, planted: 0, propagated: 0, sold: 0, harvested: 0 },
    otter: { feeds: 0, name: OTTER_DEFAULT_NAME, celebrated: false },
    bird: { nextAt: FIRST_BIRD_HOURS, leaveAt: 0 },
    wildlife: { nextAt: WILDLIFE.firstHours, leaveAt: 0, id: null },
    guests: { ...NO_GUESTS, stays: {} },
    canoe: 'none',
    journal: newJournal(),
    savedAt: new Date().toISOString(),
  };
}

/**
 * The display spots used to be 4 porch + 9 garden + 10 inside (23). The garden spots are gone, so
 * old saves drop them (keeping porch and inside plants in place) and their plants go back in the bag.
 */
const OLD_SLOT_COUNT = 23;
const OLD_GARDEN = { from: 4, count: 9 };

function migrateGardenSpots(s: Partial<SaveState>): Partial<SaveState> {
  const decor = s.decor;
  if (!Array.isArray(decor) || decor.length !== OLD_SLOT_COUNT) return s;
  const garden = decor.slice(OLD_GARDEN.from, OLD_GARDEN.from + OLD_GARDEN.count);
  const inventory = { ...(s.inventory ?? {}) };
  for (const sp of garden) if (sp && SPECIES_IDS.includes(sp)) inventory[`plant:${sp}`] = (inventory[`plant:${sp}`] ?? 0) + 1;
  return {
    ...s,
    inventory,
    decor: [...decor.slice(0, OLD_GARDEN.from), ...decor.slice(OLD_GARDEN.from + OLD_GARDEN.count)],
  };
}

/** Fills in anything missing from an older or partial save so the game never reads undefined. */
export function normalizeSave(raw: unknown): SaveState | null {
  if (!raw || typeof raw !== 'object') return null;
  const base = newGameState();
  const s = migrateGardenSpots(raw as Partial<SaveState>);
  const fit = <T,>(arr: T[] | undefined, fallback: T[]) => fallback.map((f, i) => arr?.[i] ?? f);
  const out: SaveState = {
    ...base,
    ...s,
    version: 1,
    inventory: { ...(s.inventory ?? base.inventory) },
    tools: { ...base.tools, ...s.tools },
    pots: Array.isArray(s.pots) ? s.pots : [],
    decor: fit(s.decor, base.decor),
    rocks: fit(s.rocks, base.rocks),
    compost: s.compost ?? base.compost,
    compostLevel: Math.max(1, Math.min(MAX_COMPOST_LEVEL, Math.floor(Number(s.compostLevel) || 1))),
    seedTrees: fit(s.seedTrees, base.seedTrees).map((t) => ({ readyAt: Math.max(0, Number(t?.readyAt) || 0) })),
    growth: normalizeGrowth(s.growth, Math.max(0, Number(s.clock?.elapsed) || 0)),
    field: {
      level: Math.max(0, Math.min(FIELD.builds.length, Math.floor(Number(s.field?.level) || 0))),
      beds: fit(s.field?.beds, base.field.beds).map(validBed),
    },
    cabin: { ...base.cabin, ...s.cabin },
    greenhouse: normalizeGreenhouse(s.greenhouse),
    greenhouseBuild: normalizeBuild(s.greenhouseBuild, GREENHOUSE.stages.length),
    spireHouse: normalizeSpireHouse(s.spireHouse),
    spireHouseBuild: normalizeBuild(s.spireHouseBuild, SPIRE_HOUSE.stages.length),
    cabinUpgrade: normalizeCabinUpgrade(s.cabinUpgrade),
    clock: { ...base.clock, ...s.clock },
    tutorial: { ...base.tutorial, ...s.tutorial },
    stats: { ...base.stats, ...s.stats },
    // Older saves have no name: the otter is Otis.
    otter: {
      feeds: Math.max(0, Number(s.otter?.feeds) || 0),
      name: validOtterName(s.otter?.name),
      celebrated: s.otter?.celebrated === true,
    },
    bird: {
      // Older saves get their first bird a few hours after they next play.
      nextAt: Number.isFinite(Number(s.bird?.nextAt))
        ? Math.max(0, Number(s.bird!.nextAt))
        : Math.max(0, Number(s.clock?.elapsed) || 0) + FIRST_BIRD_HOURS,
      leaveAt: Math.max(0, Number(s.bird?.leaveAt) || 0),
    },
    canoe: s.canoe === 'paid' || s.canoe === 'built' ? s.canoe : 'none',
    wildlife: normalizeWildlife(s.wildlife, Math.max(0, Number(s.clock?.elapsed) || 0)),
    guests: normalizeGuests(s.guests),
    playSeconds: Math.max(0, Number(s.playSeconds) || 0),
  };
  // Older saves have no journal: start one, filled in with what the save already shows.
  out.journal = normalizeJournal(s.journal, {
    decor: out.decor,
    inventory: out.inventory,
    pots: out.pots,
    beds: out.field.beds,
    growth: out.growth,
    otterFeeds: out.otter.feeds,
  });
  return out;
}

/** Older saves get their first visitor a few hours after they next play. */
function normalizeWildlife(raw: Partial<WildlifeSave> | undefined, elapsed: number): WildlifeSave {
  const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null);
  const id = WILDLIFE_IDS.includes(raw?.id as WildlifeId) ? (raw!.id as WildlifeId) : null;
  const leaveAt = id ? (num(raw?.leaveAt) ?? 0) : 0;
  return { nextAt: num(raw?.nextAt) ?? elapsed + WILDLIFE.firstHours, leaveAt, id: leaveAt > 0 ? id : null };
}

/** Keeps only what makes sense: a visit needs its guest and its times, a gift a guest and an amount. */
function normalizeGuests(raw: Partial<GuestSave> | undefined): GuestSave {
  const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : 0);
  const guest = (v: unknown) => (GUEST_IDS.includes(v as GuestId) ? (v as GuestId) : null);
  const id = guest(raw?.id);
  const leaveAt = num(raw?.leaveAt);
  const departAt = num(raw?.departAt);
  const phase = id && raw?.phase === 'asking' && leaveAt > 0 ? 'asking' : id && raw?.phase === 'staying' && departAt > 0 ? 'staying' : 'away';
  const g = raw?.gift;
  const from = guest(g?.from);
  const amount = Math.floor(num(g?.amount));
  const stays: GuestSave['stays'] = {};
  for (const gid of GUEST_IDS) {
    const n = Math.floor(num(raw?.stays?.[gid]));
    if (n > 0) stays[gid] = n;
  }
  return {
    nextAt: num(raw?.nextAt),
    phase,
    id: phase === 'away' ? null : id,
    leaveAt: phase === 'asking' ? leaveAt : 0,
    departAt: phase === 'staying' ? departAt : 0,
    gift: from && typeof g?.item === 'string' && amount > 0 ? { from, item: g.item, amount, keepsake: g.keepsake === true } : null,
    stays,
    last: guest(raw?.last),
  };
}

/**
 * Older saves timed growth on elapsed hours, so their clocks start at the elapsed hours: every pot,
 * bed and tree carries on exactly where it was.
 */
function normalizeGrowth(g: Partial<GrowthClocks> | undefined, elapsed: number): GrowthClocks {
  const v = (n: unknown) => (Number.isFinite(Number(n)) && Number(n) >= 0 ? Number(n) : elapsed);
  return { pots: v(g?.pots), beds: v(g?.beds), trees: v(g?.trees), greenhouse: v(g?.greenhouse) };
}

function normalizeGreenhouse(g: Partial<GreenhouseSave> | undefined): GreenhouseSave {
  const day = Number(g?.builtDay);
  return {
    seen: g?.seen === true,
    started: g?.started === true,
    visited: g?.visited === true,
    logsBack: g?.logsBack === true,
    builtDay: g?.builtDay != null && Number.isFinite(day) ? day : null,
    pots: Array.isArray(g?.pots) ? g.pots.filter((p) => p && SPECIES_IDS.includes(p.species)).slice(0, GREENHOUSE_CAPACITY) : [],
  };
}

function normalizeSpireHouse(h: Partial<SpireHouseSave> | undefined): SpireHouseSave {
  const day = Number(h?.builtDay);
  return {
    visited: h?.visited === true,
    rubbleBack: h?.rubbleBack === true,
    builtDay: h?.builtDay != null && Number.isFinite(day) ? day : null,
    decor: HOUSE_SLOTS.map((_, i) => {
      const sp = h?.decor?.[i];
      return sp && SPECIES_IDS.includes(sp) ? sp : null;
    }),
  };
}

function normalizeCabinUpgrade(c: Partial<CabinUpgradeSave> | undefined): CabinUpgradeSave {
  const hours = (n: unknown) => (n != null && Number.isFinite(Number(n)) && Number(n) >= 0 ? Number(n) : null);
  let startedAt = hours(c?.startedAt);
  let readyAt = hours(c?.readyAt);
  // One without the other (a partial save): fill it in from the configured length.
  if (startedAt !== null && readyAt === null) readyAt = startedAt + CABIN_UPGRADE_HOURS;
  if (readyAt !== null && startedAt === null) startedAt = Math.max(0, readyAt - CABIN_UPGRADE_HOURS);
  return { seen: c?.seen === true, startedAt, readyAt, done: c?.done === true };
}

function normalizeBuild(b: Partial<CabinSave> | undefined, stages: number): CabinSave {
  const phase = b?.phase === 'building' || b?.phase === 'done' ? b.phase : 'plot';
  return {
    phase,
    stageIndex: Math.max(0, Math.min(stages, Math.floor(Number(b?.stageIndex) || 0))),
    stageT: Math.max(0, Math.min(1, Number(b?.stageT) || 0)),
    paidStage: Math.max(-1, Math.floor(Number(b?.paidStage ?? -1))),
  };
}

function validBed(b: Bed | null | undefined): Bed | null {
  if (!b || !SPECIES_IDS.includes(b.species)) return null;
  const plantedAt = Number(b.plantedAt);
  const hours = Number(b.hours);
  return Number.isFinite(plantedAt) && hours > 0 ? { species: b.species, plantedAt, hours } : null;
}
