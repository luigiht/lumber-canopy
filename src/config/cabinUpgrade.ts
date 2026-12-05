import type { ItemId } from '@/game/items';

/**
 * The one-time cabin upgrade, paid for at the workbench once every plant spot has a plant. It then
 * finishes on its own after `days` in-game days (sleeping passes the time). The bigger interior it
 * opens up (the living room and the guest bedroom in the new wing) is laid out in config/interior.ts
 * and built in world/interior.ts.
 */
export const CABIN_UPGRADE = {
  cost: { driftwood: 24, metal: 4, rope: 4, nails: 6 } as Partial<Record<ItemId, number>>,
  /** In-game days from paying to finished. */
  days: 3,
} as const;

/** In-game hours from paying to finished (read against `clock.elapsed`). */
export const CABIN_UPGRADE_HOURS = CABIN_UPGRADE.days * 24;
