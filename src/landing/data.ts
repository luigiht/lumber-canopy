import { SPECIES, SPECIES_IDS, type SpeciesId } from '@/game/plants';
import { CABIN } from '@/config/cabin';
import { TOOLS, TOOL_IDS, MAX_TOOL_LEVEL } from '@/game/tools';
import { BASE_DECOR_COUNT, DECOR_SLOTS } from '@/config/stations';
import { OTTER_LEVELS, FRIEND_FEEDS } from '@/game/otter';
import { LANGUAGES } from '@/i18n';
import { CALENDAR } from '@/config/calendar';
import { MATERIAL_IDS, MATERIALS, formatCost, type Cost } from '@/game/items';
import { CONTROLS, TOUCH_CONTROLS } from '@/config/controls';
import { GREENHOUSE, GREENHOUSE_CAPACITY } from '@/config/greenhouse';
import { CHAPTER_IDS, TOTAL_PAGES } from '@/game/journal';
import { WEATHER_KINDS } from '@/config/seasons';
import { CABIN_UPGRADE } from '@/config/cabinUpgrade';
import { GUEST_IDS } from '@/config/guests';

/*
 * Everything the landing page counts or lists, read straight from the game's own config, so every
 * number on the page matches the game (and each other) as the game changes.
 */

export const COUNTS = {
  plants: SPECIES_IDS.length,
  stages: CABIN.stages.length,
  tools: TOOL_IDS.length,
  toolLevels: MAX_TOOL_LEVEL,
  // The spots every finished cabin has; the wing's extra ones come with the cabin upgrade.
  spots: BASE_DECOR_COUNT,
  porchSpots: DECOR_SLOTS.filter((d) => d.porch).length,
  insideSpots: DECOR_SLOTS.filter((d) => d.interior && !d.expansion).length,
  materials: MATERIAL_IDS.length,
  otterLevels: OTTER_LEVELS.length,
  friendFeeds: FRIEND_FEEDS,
  languages: LANGUAGES.length,
  seasons: CALENDAR.seasons.length,
  daysPerSeason: CALENDAR.daysPerSeason,
  greenhouseStages: GREENHOUSE.stages.length,
  greenhousePots: GREENHOUSE_CAPACITY,
  wingSpots: DECOR_SLOTS.length - BASE_DECOR_COUNT,
  upgradeDays: CABIN_UPGRADE.days,
  journalPages: TOTAL_PAGES,
  journalChapters: CHAPTER_IDS.length,
  weatherKinds: WEATHER_KINDS.length,
  guests: GUEST_IDS.length,
};

/*
 * Text on the landing page is written in English and translated with t() where it's shown (the
 * page renders in English on the server, then switches to the visitor's language in the browser).
 */

/** The page's sections, for the header and footer navigation. */
export const NAV = [
  { href: '#gameplay', label: 'Gameplay' },
  { href: '#plants', label: 'Plants' },
  { href: '#cabin', label: 'Cabin' },
  { href: '#features', label: 'Features' },
  { href: '#faq', label: 'FAQ' },
];

/** Two-digit card numbers: 01, 02, … */
export const num = (i: number) => String(i + 1).padStart(2, '0');

/** Questions and answers, also used untranslated for the page's FAQ structured data. {languages} is filled by languageList. */
export const FAQ = [
  {
    q: 'Is it free?',
    a: 'Yes. Lumber & Canopy is free to play in your browser, with nothing to download or install.',
  },
  {
    q: 'Do I need an account?',
    a: 'You create one when you start, with a name, an email and a password, so your game is saved and you can carry on from any device. Your email is only used to save your game.',
  },
  {
    q: 'Does it work on my phone?',
    a: 'Yes. Tap to walk, pinch to zoom and drag to turn the view. Every action has an on-screen button, and the layout adapts to small screens in portrait or landscape.',
  },
  {
    q: 'Will I lose my progress?',
    a: 'No. The game saves on its own a moment after every change, and every few seconds as you play. If your connection drops, it keeps saving in your browser and syncs as soon as you are back online.',
  },
  {
    q: 'Is anything cut down?',
    a: 'Never. The cabin is built from driftwood, scrap and rope fished out of the river and loose stones it leaves behind. No trees are felled and no fish are caught: the rod only ever brings up debris.',
  },
  {
    q: 'Which languages can I play in?',
    a: '{languages}. Change it from the start screen or in Settings at any time.',
  },
];

/** "A, B and C", with the word for "and" passed in (translated or not). */
export function listOf(items: string[], and: string) {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`;
}

export const languageList = (and: string) => listOf(LANGUAGES.map((l) => l.label), and);

/** How fast a plant grows from a cutting, in words (the card's tag). */
export function growthTag(id: SpeciesId) {
  const h = SPECIES[id].hours;
  return h <= 7 ? 'Quick grower' : h <= 11 ? 'Steady grower' : 'Slow grower';
}

export const PLANTS = SPECIES_IDS.map((id) => ({
  id,
  name: SPECIES[id].name,
  blurb: SPECIES[id].blurb,
  tag: growthTag(id),
  hours: SPECIES[id].hours,
}));

/** One line per build stage, written for the page; the names and costs come from the game. */
const STAGE_LINES: Record<string, string> = {
  footing: 'River stones laid square on the bare plot.',
  floor: 'Driftwood planks: somewhere to stand.',
  frame: 'Posts, beams and a roof ridge take shape.',
  walls: 'Board-and-batten walls and bright windows.',
  chimney: 'A stone chimney for the fireplace inside.',
  roof: 'Slate shingles keep the mist out.',
  porch: 'Steps, railings and planters. Home.',
};

export const STAGES = CABIN.stages.map((s, i) => ({
  id: s.id,
  n: num(i),
  name: s.name,
  line: STAGE_LINES[s.id] ?? '',
  cost: formatCost(s.cost as Cost),
}));

export const TOOL_CARDS = TOOL_IDS.map((id) => ({ id, name: TOOLS[id].name, icon: TOOLS[id].icon, effects: TOOLS[id].effects }));

export const OTTER_NAMES = OTTER_LEVELS.map((l) => l.name);

export const MATERIAL_NAMES = MATERIAL_IDS.map((id) => MATERIALS[id].name);

/** Gestures listed alongside keys in CONTROLS that belong in the touch column, not the keyboard one. */
const TOUCH_GESTURES = ['Tap', 'Pinch', 'Two fingers'];

/** Keyboard and touch controls side by side, matched by action. */
export const CONTROL_ROWS = CONTROLS.map((c) => ({
  action: c.action,
  keys: c.keys.filter((k) => !TOUCH_GESTURES.includes(k)),
  touch: TOUCH_CONTROLS.find((tc) => tc.action === c.action)?.keys ?? null,
}));
