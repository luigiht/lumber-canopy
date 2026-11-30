import { t } from '@/i18n';

/** Friendship with the river otter: it grows with every seed you feed it. */

export interface OtterLevel {
  /** Total feeds needed to reach this level. */
  feeds: number;
  name: string;
  /** Chance a find is rare (fishing is 8–18%). */
  rare: number;
  /** Extra items on common and uncommon finds. */
  extra: number;
}

export const OTTER_LEVELS: OtterLevel[] = [
  { feeds: 3, name: 'Friend', rare: 0.15, extra: 0 },
  { feeds: 10, name: 'Good friend', rare: 0.22, extra: 0 },
  { feeds: 25, name: 'Best friend', rare: 0.3, extra: 1 },
];

/** Feeds before the otter trusts you enough to follow you. */
export const FRIEND_FEEDS = OTTER_LEVELS[0].feeds;

export const isFriend = (feeds: number) => feeds >= FRIEND_FEEDS;

/** Current level (1-based), or 0 before friendship. */
export function otterLevel(feeds: number) {
  let level = 0;
  OTTER_LEVELS.forEach((l, i) => {
    if (feeds >= l.feeds) level = i + 1;
  });
  return level;
}

/** Feeds needed for the next level, or null at the top. */
export function nextLevelAt(feeds: number) {
  return OTTER_LEVELS.find((l) => feeds < l.feeds)?.feeds ?? null;
}

// ---- Name -------------------------------------------------------------------------------------

/** The otter's name until the player gives it a new one. */
export const OTTER_DEFAULT_NAME = 'Otis';
export const OTTER_NAME_MAX = 16;

/** Saved otter state: seeds fed, its name, and whether the best-friend celebration has played. */
export interface OtterSave {
  feeds: number;
  name: string;
  /** The best-friend celebration (with the offer to rename) has been shown. */
  celebrated: boolean;
}

/** Full hearts: renaming unlocks here. */
export const isBestFriend = (feeds: number) => otterLevel(feeds) === OTTER_LEVELS.length;

export type NameProblem = 'empty' | 'long' | 'chars' | 'letter';

/**
 * Checks a name the player typed: trimmed (inner runs of spaces become one), 1–16 characters,
 * only letters, numbers, spaces, apostrophes and hyphens, with at least one letter.
 */
export function checkOtterName(raw: string): { name: string; problem: NameProblem | null } {
  const name = raw.trim().replace(/\s+/g, ' ').replace(/’/g, "'");
  if (!name) return { name, problem: 'empty' };
  if ([...name].length > OTTER_NAME_MAX) return { name, problem: 'long' };
  if (!/^[\p{L}\p{M}\p{N}' -]+$/u.test(name)) return { name, problem: 'chars' };
  if (!/\p{L}/u.test(name)) return { name, problem: 'letter' };
  return { name, problem: null };
}

/** How the otter is always named: "Otis, the otter", "Pebble, the otter". */
export const otterDisplayName = (name: string) => t('{name}, the otter', { name });

/** A saved name, or the default when it's missing or no longer valid. */
export function validOtterName(raw: unknown) {
  if (typeof raw !== 'string') return OTTER_DEFAULT_NAME;
  const { name, problem } = checkOtterName(raw);
  return problem ? OTTER_DEFAULT_NAME : name;
}
