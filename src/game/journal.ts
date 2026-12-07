import { t } from '@/i18n';
import { WEATHER, WEATHER_KINDS, seasonOf, type WeatherKind } from '@/config/seasons';
import { SPECIES, SPECIES_IDS, potStage, type Bed, type Pot, type SpeciesId } from './plants';
import { BIRD_GIFT_ITEMS, OTTER_FIND_MATERIALS } from './loot';
import { itemDef, parsePlantItem, plantIcon, type ItemId } from './items';
import { OTTER_LEVELS, otterLevel } from './otter';
import { WILDLIFE_DEFS, WILDLIFE_IDS, type WildlifeId } from '@/config/wildlife';
import { GUEST_DEFS, GUEST_IDS, type GuestId } from '@/config/guests';

/**
 * The naturalist's journal: a page for every plant species grown, every bird gift, every otter find,
 * every seasonal animal fed, every kind of weather seen and every guest who has stayed the night (the
 * guest book), unlocked as the player discovers them, plus the otter's page.
 * Each counted chapter gives a small reward when complete; the whole journal adds a keepsake to the
 * cabin. Rules only: the book itself is ui/panels/JournalPanel.tsx.
 */

export type Chapter = 'plants' | 'gifts' | 'finds' | 'wildlife' | 'weather' | 'guests';
export const CHAPTER_IDS: Chapter[] = ['plants', 'gifts', 'finds', 'wildlife', 'weather', 'guests'];

/** Otter finds are grouped: one page per material, plus one for all seeds and one for all cuttings. */
export type FindKey = ItemId | 'seeds' | 'cuttings';

/** Every page in each counted chapter, in the order the book shows them. */
export const PAGES: Record<Chapter, string[]> = {
  plants: SPECIES_IDS,
  gifts: BIRD_GIFT_ITEMS,
  finds: [...OTTER_FIND_MATERIALS, 'seeds', 'cuttings'],
  wildlife: WILDLIFE_IDS,
  weather: WEATHER_KINDS,
  guests: GUEST_IDS,
};

export const TOTAL_PAGES = CHAPTER_IDS.reduce((n, c) => n + PAGES[c].length, 0);

export const CHAPTER_NAMES: Record<Chapter, string> = {
  plants: 'Plants',
  gifts: 'Bird gifts',
  finds: 'Otter finds',
  wildlife: 'Wildlife',
  weather: 'Weather',
  guests: 'Guest book',
};

/** How to find what's still missing, shown on a locked page. */
export const CHAPTER_HINTS: Record<Chapter, string> = {
  plants: 'Grow one to full size at the potting table or in the garden field.',
  gifts: 'Feed a visiting bird a seed: rarer seeds bring rarer gifts.',
  finds: 'Feed your otter friend a seed and see what it brings back from the river.',
  wildlife: 'Feed a seed to the animals that visit with the seasons: ducks in spring, a heron in summer, a fox in autumn and a deer in winter.',
  weather: 'Keep an eye on the sky. Each season brings its own weather.',
  guests: 'Once the cabin has its guest bedroom, travellers may knock in the late afternoon. Welcome them in for the night.',
};

/** What completing each chapter gives (once). `coins` is coins; anything else is an item. */
export const CHAPTER_REWARDS: Record<Chapter, Partial<Record<string, number>>> = {
  plants: { coins: 30, 'seed:orchid': 1 },
  gifts: { coins: 20, 'seed:paradise': 2 },
  finds: { coins: 15, copper: 2 },
  wildlife: { coins: 25 },
  weather: { coins: 20 },
  guests: { coins: 30, 'seed:paradise': 1 },
};

/** Elapsed-free record of discoveries: each page's key maps to the day it was first found (0 = before the journal). */
export interface JournalSave {
  plants: Partial<Record<string, number>>;
  gifts: Partial<Record<string, number>>;
  finds: Partial<Record<string, number>>;
  /** Species the otter has brought as seeds and as cuttings, in the order found. */
  findSpecies: { seeds: SpeciesId[]; cuttings: SpeciesId[] };
  /** Seasonal animals, by the day each was first fed. */
  wildlife: Partial<Record<string, number>>;
  weather: Partial<Record<string, number>>;
  /** Guests, by the day each first stayed the night (the guest book). */
  guests: Partial<Record<string, number>>;
  /** The otter's friendship: day of each milestone, finds brought back, and every name it has had. */
  otter: { met?: number; friend?: number; goodFriend?: number; bestFriend?: number; finds: number; names: { name: string; day: number }[] };
  /** Chapters (and 'all') whose reward has been given. */
  rewards: string[];
  /** Pages found but not opened yet, as `chapter:key`. */
  unseen: string[];
}

export function newJournal(): JournalSave {
  return {
    plants: {},
    gifts: {},
    finds: {},
    findSpecies: { seeds: [], cuttings: [] },
    wildlife: {},
    weather: {},
    guests: {},
    otter: { finds: 0, names: [] },
    rewards: [],
    unseen: [],
  };
}

export const pageId = (chapter: Chapter, key: string) => `${chapter}:${key}`;

/** The journal page an otter find belongs to. */
export function findPageFor(item: ItemId): { key: FindKey; species?: SpeciesId } {
  const p = parsePlantItem(item);
  if (p && p.kind !== 'plant') return { key: p.kind === 'seed' ? 'seeds' : 'cuttings', species: p.species };
  return { key: item };
}

export const chapterFound = (j: JournalSave, c: Chapter) => PAGES[c].filter((k) => k in j[c]).length;
export const chapterComplete = (j: JournalSave, c: Chapter) => chapterFound(j, c) === PAGES[c].length;
export const totalFound = (j: JournalSave) => CHAPTER_IDS.reduce((n, c) => n + chapterFound(j, c), 0);
export const journalComplete = (j: JournalSave) => CHAPTER_IDS.every((c) => chapterComplete(j, c));

/** A page's title, translated. */
export function pageName(c: Chapter, key: string) {
  if (c === 'plants') return t(SPECIES[key as SpeciesId]?.name ?? key);
  if (c === 'weather') return t(WEATHER[key as WeatherKind]?.label ?? key);
  if (c === 'wildlife') return t(WILDLIFE_DEFS[key as WildlifeId]?.name ?? key);
  if (c === 'guests') return GUEST_DEFS[key as GuestId]?.name ?? key;
  if (c === 'finds' && key === 'seeds') return t('Seeds');
  if (c === 'finds' && key === 'cuttings') return t('Cuttings');
  return itemDef(key as ItemId).name;
}

/** The pixel icon for a page. */
export function pageIcon(c: Chapter, key: string): string {
  if (c === 'plants') return plantIcon(key as SpeciesId);
  if (c === 'weather') return WEATHER_ICON[key as WeatherKind] ?? 'sun';
  if (c === 'wildlife') return WILDLIFE_DEFS[key as WildlifeId]?.icon ?? 'unknown';
  if (c === 'guests') return GUEST_DEFS[key as GuestId]?.icon ?? 'unknown';
  if (c === 'finds' && key === 'seeds') return 'seed';
  if (c === 'finds' && key === 'cuttings') return 'sprout';
  return itemDef(key as ItemId).icon;
}

const WEATHER_ICON: Partial<Record<WeatherKind, string>> = {
  clear: 'sun',
  overcast: 'cloud',
  mist: 'fog',
  fog: 'fog',
  lightRain: 'rain',
  showers: 'rain',
  rain: 'rain',
  storm: 'storm',
  windy: 'wind',
  lightSnow: 'snow',
  heavySnow: 'snow',
};

/**
 * "Autumn · Day 45" for a day count (days since the game began, as in the HUD), or null for
 * discoveries made before the journal.
 */
export function dateLabel(day: number | undefined) {
  if (!day) return null;
  return t('{season} · Day {day}', { season: t(seasonOf(day)), day });
}

/** The reward for a chapter, as text: "30 coins and 1 × Moth orchid seeds". */
export function rewardText(c: Chapter) {
  const parts = Object.entries(CHAPTER_REWARDS[c]).map(([id, n]) =>
    id === 'coins' ? t('{n} coins', { n: n ?? 0 }) : `${n} × ${itemDef(id as ItemId).name}`,
  );
  return parts.join(t(' and '));
}

/**
 * Fills in a saved journal (or starts one), and backfills what a save already shows was found before
 * the journal existed: plants grown (on display, in the bag, or mature in pots and beds), the otter's
 * friendship levels, and seeds and cuttings of species in the bag. Those pages carry no date.
 */
export function normalizeJournal(
  raw: Partial<JournalSave> | undefined,
  ctx: {
    decor: (SpeciesId | null)[];
    inventory: Record<string, number>;
    pots: Pot[];
    beds: (Bed | null)[];
    growth: { pots: number; beds: number };
    otterFeeds: number;
  },
): JournalSave {
  const base = newJournal();
  const days = (rec: unknown, keys: string[]) => {
    const out: Partial<Record<string, number>> = {};
    if (rec && typeof rec === 'object')
      for (const [k, v] of Object.entries(rec as Record<string, unknown>))
        if (keys.includes(k) && Number.isFinite(Number(v))) out[k] = Math.max(0, Math.floor(Number(v)));
    return out;
  };
  const speciesList = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is SpeciesId => SPECIES_IDS.includes(s)) : []);
  const o = raw?.otter;
  const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : undefined);
  const j: JournalSave = {
    plants: days(raw?.plants, PAGES.plants),
    gifts: days(raw?.gifts, PAGES.gifts),
    finds: days(raw?.finds, PAGES.finds),
    findSpecies: { seeds: speciesList(raw?.findSpecies?.seeds), cuttings: speciesList(raw?.findSpecies?.cuttings) },
    wildlife: days(raw?.wildlife, PAGES.wildlife),
    weather: days(raw?.weather, PAGES.weather),
    guests: days(raw?.guests, PAGES.guests),
    otter: {
      met: num(o?.met),
      friend: num(o?.friend),
      goodFriend: num(o?.goodFriend),
      bestFriend: num(o?.bestFriend),
      finds: num(o?.finds) ?? 0,
      names: Array.isArray(o?.names)
        ? o!.names.filter((n) => n && typeof n.name === 'string').map((n) => ({ name: n.name, day: num(n.day) ?? 0 }))
        : base.otter.names,
    },
    rewards: Array.isArray(raw?.rewards) ? raw!.rewards.filter((r) => typeof r === 'string') : [],
    unseen: Array.isArray(raw?.unseen) ? raw!.unseen.filter((r) => typeof r === 'string') : [],
  };

  // Backfill from what the save already shows.
  const grown = new Set<SpeciesId>();
  for (const sp of ctx.decor) if (sp) grown.add(sp);
  for (const [id, n] of Object.entries(ctx.inventory)) {
    const p = parsePlantItem(id);
    if (p?.kind === 'plant' && n > 0) grown.add(p.species);
  }
  for (const pot of ctx.pots) if (potStage(pot, ctx.growth.pots) === 3) grown.add(pot.species);
  for (const bed of ctx.beds) if (bed && potStage(bed, ctx.growth.beds) === 3) grown.add(bed.species);
  for (const sp of grown) if (!(sp in j.plants)) j.plants[sp] = 0;

  const level = otterLevel(ctx.otterFeeds);
  const ot = j.otter;
  if (ctx.otterFeeds > 0 && ot.met === undefined) ot.met = 0;
  if (level >= 1 && ot.friend === undefined) ot.friend = 0;
  if (level >= 2 && ot.goodFriend === undefined) ot.goodFriend = 0;
  if (level >= OTTER_LEVELS.length && ot.bestFriend === undefined) ot.bestFriend = 0;
  return j;
}
