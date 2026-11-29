import type { ItemId } from '@/game/items';

/** One level of the compost heap: how much soil it holds, how fast it refills, how much one dig gives, and what the upgrade to it costs. */
export interface CompostLevel {
  max: number;
  refillHours: number;
  perDig: number;
  /** Cost to upgrade to this level (the first level is free). */
  cost: Partial<Record<ItemId, number>>;
}

/** The compost heap, upgraded at the workbench. Level 1 is where every game starts. */
export const COMPOST_LEVELS: CompostLevel[] = [
  { max: 4, refillHours: 6, perDig: 1, cost: {} },
  { max: 6, refillHours: 4.5, perDig: 1, cost: { stone: 4, scrapWood: 3 } },
  { max: 8, refillHours: 3, perDig: 2, cost: { stone: 6, scrapWood: 4, nails: 3, metal: 2 } },
];

export const MAX_COMPOST_LEVEL = COMPOST_LEVELS.length;

/** The stats for a compost level (clamped to 1..MAX_COMPOST_LEVEL). */
export const compostStats = (level: number) => COMPOST_LEVELS[Math.max(1, Math.min(MAX_COMPOST_LEVEL, level)) - 1];
