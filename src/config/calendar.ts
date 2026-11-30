import { DAYS_PER_SEASON, SEASON_IDS } from './seasons';

/** In-game calendar. Seasons cycle in this order, each lasting `daysPerSeason` in-game days (see seasons.ts). */
export const CALENDAR = {
  daysPerSeason: DAYS_PER_SEASON,
  seasons: SEASON_IDS,
};

export { seasonOf, dayInSeason, type Season } from './seasons';
