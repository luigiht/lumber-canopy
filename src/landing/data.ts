import { SPECIES, SPECIES_IDS, type SpeciesId } from '@/game/plants';
import { CABIN } from '@/config/cabin';
import { TOOLS, TOOL_IDS, MAX_TOOL_LEVEL } from '@/game/tools';
import { DECOR_SLOTS } from '@/config/stations';
import { OTTER_LEVELS, FRIEND_FEEDS } from '@/game/otter';
import { LANGUAGES } from '@/i18n';
import { CALENDAR } from '@/config/calendar';
import { MATERIAL_IDS, MATERIALS, formatCost, type Cost } from '@/game/items';
import { CONTROLS, TOUCH_CONTROLS } from '@/config/controls';

/*
 * Everything the landing page counts or lists, read straight from the game's own config, so every
 * number on the page matches the game (and each other) as the game changes.
 */

export const COUNTS = {
  plants: SPECIES_IDS.length,
  stages: CABIN.stages.length,
  tools: TOOL_IDS.length,
  toolLevels: MAX_TOOL_LEVEL,
  spots: DECOR_SLOTS.length,
  porchSpots: DECOR_SLOTS.filter((d) => d.porch).length,
  insideSpots: DECOR_SLOTS.filter((d) => d.interior).length,
  materials: MATERIAL_IDS.length,
  otterLevels: OTTER_LEVELS.length,
  friendFeeds: FRIEND_FEEDS,
  languages: LANGUAGES.length,
  seasons: CALENDAR.seasons.length,
  daysPerSeason: CALENDAR.daysPerSeason,
};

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
