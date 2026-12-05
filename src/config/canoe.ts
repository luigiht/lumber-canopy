import type { Cost } from '@/game/items';

/**
 * The canoe, made at the workbench from driftwood lashed with rope. Once built it sits in slot 4 of
 * the toolbar; launching it on the river and floating downstream comes later.
 */
export const CANOE = {
  cost: { driftwood: 12, rope: 4 } as Cost,
  /** Seconds of hammering at the workbench at hammer level 1 (faster with a better hammer). */
  seconds: 10,
  /** Its toolbar slot and hotkey, after the three tools. */
  key: '4',
};
