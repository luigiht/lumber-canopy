/**
 * Seasons and weather: how long a season lasts, how the valley looks in each, how long its days
 * are, which weather it brings, and how fast things grow. Plain data plus small pure helpers; the
 * engine and the game rules read everything from here.
 *
 * Colours are sRGB hex like the voxel palette. Season colours blend in over the first in-game day of
 * each season, so nothing swaps at once.
 */

export const SEASON_IDS = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
export type Season = (typeof SEASON_IDS)[number];

/** In-game days per season (four seasons make a year). */
export const DAYS_PER_SEASON = 7;

/** In-game hours a new season's colours, day length and light take to blend in. */
export const SEASON_BLEND_HOURS = 24;

export type WeatherKind =
  | 'clear'
  | 'overcast'
  | 'mist'
  | 'lightRain'
  | 'showers'
  | 'rain'
  | 'storm'
  | 'fog'
  | 'windy'
  | 'lightSnow'
  | 'heavySnow';

export const WEATHER_KINDS: WeatherKind[] = [
  'clear',
  'overcast',
  'mist',
  'lightRain',
  'showers',
  'rain',
  'storm',
  'fog',
  'windy',
  'lightSnow',
  'heavySnow',
];

/** What each kind of weather does, each 0..1. The engine blends between them when weather changes. */
export interface WeatherParams {
  /** Rain falling. */
  rain: number;
  /** Snow falling. */
  snow: number;
  /** Cloud cover: dims and greys the light. */
  cloud: number;
  /** Fog rolling in: pulls the mist closer and thickens the mist banks. */
  fog: number;
  /** Wind: slants rain and snow, blows leaves, louder wind sound. */
  wind: number;
  /** Lightning and thunder (storms only). */
  storm: number;
}

/** Each kind of weather: its name, a line for the journal, and its effects. */
export const WEATHER: Record<WeatherKind, WeatherParams & { label: string; note: string }> = {
  clear: { label: 'Clear', note: 'Open skies over the valley; the mist thins to a light haze.', rain: 0, snow: 0, cloud: 0, fog: 0, wind: 0.1, storm: 0 },
  overcast: { label: 'Overcast', note: 'A grey lid of cloud. Flat, soft light and no shadows to speak of.', rain: 0, snow: 0, cloud: 0.7, fog: 0.15, wind: 0.2, storm: 0 },
  // Morning mist: thick fog early on that burns off by late morning (see weatherNow).
  mist: { label: 'Morning mist', note: 'Fog pooled in the valley at dawn, burning off by late morning.', rain: 0, snow: 0, cloud: 0.25, fog: 0.85, wind: 0.05, storm: 0 },
  lightRain: { label: 'Light rain', note: 'A fine drizzle that beads on leaves and darkens the paths.', rain: 0.35, snow: 0, cloud: 0.6, fog: 0.15, wind: 0.15, storm: 0 },
  // Showers come and go every hour or so (see weatherNow).
  showers: { label: 'Rain showers', note: 'Bursts of rain that come and go, with bright spells in between.', rain: 0.75, snow: 0, cloud: 0.55, fog: 0.1, wind: 0.3, storm: 0 },
  rain: { label: 'Rain', note: 'Steady rain drumming on the roof. The garden beds drink it up.', rain: 0.8, snow: 0, cloud: 0.85, fog: 0.3, wind: 0.35, storm: 0 },
  storm: { label: 'Thunderstorm', note: 'Heavy rain, wind in the pines and thunder rolling down the valley.', rain: 1, snow: 0, cloud: 1, fog: 0.2, wind: 0.7, storm: 1 },
  fog: { label: 'Fog', note: 'Thick fog rolling through the trees; the far bank disappears.', rain: 0, snow: 0, cloud: 0.6, fog: 1, wind: 0.05, storm: 0 },
  windy: { label: 'Windy', note: 'Gusts down the valley, sending leaves tumbling across the grass.', rain: 0, snow: 0, cloud: 0.35, fog: 0, wind: 1, storm: 0 },
  lightSnow: { label: 'Light snow', note: 'Slow flakes drifting down and settling on the boughs.', rain: 0, snow: 0.4, cloud: 0.6, fog: 0.2, wind: 0.15, storm: 0 },
  heavySnow: { label: 'Heavy snow', note: 'Snow falling thick and fast, hushing the whole valley.', rain: 0, snow: 1, cloud: 0.9, fog: 0.45, wind: 0.45, storm: 0 },
};

export const WEATHER_TIMING = {
  /** Each spell of weather lasts this many in-game hours (random in the range). */
  durationHours: [2, 8] as const,
  /** In-game hours one weather takes to fade into the next. */
  fadeHours: 1,
};

/** Snow on the ground and roofs, and wet surfaces. Rates are per in-game hour. */
export const GROUND = {
  /** Snow cover gained per hour at full snowfall (light snow builds up more slowly). */
  snowBuild: 0.22,
  /** Snow cover lost per hour outside winter, and extra when it rains on it. */
  snowMelt: 0.1,
  rainMelt: 0.25,
  /** In winter the ground never drops below this patchy cover, even between snowfalls. */
  winterCover: 0.45,
  /** Surfaces get wet towards the rain amount at this rate, and dry at the slower one. */
  wetRate: 1.2,
  dryRate: 0.3,
};

export interface SeasonDef {
  /** Day length: sunrise and sunset, in in-game hours. */
  sunrise: number;
  sunset: number;
  /** Weighted weather table: kinds this season can bring and how likely each is. */
  weather: Partial<Record<WeatherKind, number>>;
  /** Growth speed multipliers. Never 0 for plants, so nothing stalls for good or dies. */
  growth: {
    /** Pots on the potting table. */
    pots: number;
    /** Raised beds in the garden field. */
    beds: number;
    /** Seed trees refilling with seeds (0 = paused). */
    trees: number;
  };
  look: SeasonLook;
}

export interface SeasonLook {
  /** Target colours for each kind of surface; the summer values are the voxel palette's own. */
  grass: number;
  /** Broadleaf canopy: three tones picked per voxel (autumn mixes orange, red and gold). */
  leaves: [number, number, number];
  pine: number;
  pineTip: number;
  shrub: number;
  flowers: number;
  /** Share of grass voxels that show flowers (spring) or fallen leaves (autumn). */
  grassFlowers: number;
  fallenLeaves: number;
  /** Share of canopy voxels in blossom. */
  blossom: number;
  /** How much of the broadleaf canopy is still on the trees at the start and end of the season. */
  canopy: [number, number];
  /** Stream: colour tint, flow speed, and how much of its edges and the falls are iced. */
  water: { tint: number; flow: number; ice: number };
  /** Light: multipliers on the sky, sun and ambient colours of the day/night cycle. */
  sky: number;
  sun: number;
  sunIntensity: number;
  ambient: number;
  /** Cabin cosiness: thicker chimney smoke and warmer windows (0 = summer). */
  cozy: number;
  /** Falling leaves or petals around the broadleaf trees (0..1). */
  leafFall: number;
  petals: number;
}

export const SEASONS: Record<Season, SeasonDef> = {
  Spring: {
    sunrise: 6.25,
    sunset: 19.25,
    weather: { clear: 5, mist: 3, lightRain: 1.5, showers: 1 },
    growth: { pots: 1.2, beds: 1.25, trees: 1.5 },
    look: {
      grass: 0x6c8c38,
      leaves: [0x86a24a, 0x93ad55, 0x7b9a43],
      pine: 0x2a4729,
      pineTip: 0x7a9a48,
      shrub: 0x55773a,
      flowers: 0xdcdacd,
      grassFlowers: 0.035,
      fallenLeaves: 0,
      blossom: 0.2,
      canopy: [1, 1],
      water: { tint: 0x7ab4d0, flow: 1.35, ice: 0 },
      sky: 0xf6f9ff,
      sun: 0xf4f7ff,
      sunIntensity: 1,
      ambient: 0xf6f9ff,
      cozy: 0.1,
      leafFall: 0,
      petals: 0.35,
    },
  },
  Summer: {
    sunrise: 5.25,
    sunset: 20.75,
    weather: { clear: 9, storm: 1 },
    growth: { pots: 1.15, beds: 1.1, trees: 1 },
    look: {
      grass: 0x456229,
      leaves: [0x46652a, 0x4b6a2c, 0x42602a],
      pine: 0x24402a,
      pineTip: 0x45622f,
      shrub: 0x395a2b,
      flowers: 0xdcdacd,
      grassFlowers: 0.006,
      fallenLeaves: 0,
      blossom: 0,
      canopy: [1, 1],
      water: { tint: 0x5f9ec0, flow: 1, ice: 0 },
      sky: 0xfff6e6,
      sun: 0xfff0d8,
      sunIntensity: 1.18,
      ambient: 0xfff8ee,
      cozy: 0,
      leafFall: 0,
      petals: 0,
    },
  },
  Autumn: {
    sunrise: 7,
    sunset: 17.75,
    weather: { overcast: 4, fog: 3, windy: 2, rain: 1 },
    growth: { pots: 0.9, beds: 0.85, trees: 0.8 },
    look: {
      grass: 0x8a8146,
      leaves: [0xcf7a2c, 0xb8432a, 0xd6a93c],
      pine: 0x22402a,
      pineTip: 0x3f5c30,
      shrub: 0x6c5a32,
      flowers: 0x9a7a50,
      grassFlowers: 0,
      fallenLeaves: 0.07,
      blossom: 0,
      canopy: [1, 0.3],
      water: { tint: 0x3f7e80, flow: 0.9, ice: 0 },
      sky: 0xfff0dc,
      sun: 0xffd9a8,
      sunIntensity: 1.05,
      ambient: 0xfff0e0,
      cozy: 0.7,
      leafFall: 0.8,
      petals: 0,
    },
  },
  Winter: {
    sunrise: 7.75,
    sunset: 16.5,
    weather: { clear: 3, lightSnow: 4, heavySnow: 2 },
    growth: { pots: 0.7, beds: 0.5, trees: 0 },
    look: {
      grass: 0x7b7c5c,
      leaves: [0x6b5a3a, 0x5e4f34, 0x75623f],
      pine: 0x223d2e,
      pineTip: 0x3c5a3c,
      shrub: 0x5a5140,
      flowers: 0x8a7a60,
      grassFlowers: 0,
      fallenLeaves: 0.02,
      blossom: 0,
      canopy: [0, 0],
      water: { tint: 0x86b2c8, flow: 0.6, ice: 1 },
      sky: 0xeef4ff,
      sun: 0xe8f0ff,
      sunIntensity: 0.92,
      ambient: 0xe8f0ff,
      cozy: 1,
      leafFall: 0,
      petals: 0,
    },
  },
};

/** Rain counts as watering the garden beds: they grow this much faster while it rains. */
export const RAIN_BED_BONUS = 0.25;

// ---- Calendar helpers ----------------------------------------------------------------------------

export function seasonIndex(day: number) {
  return Math.floor((Math.max(1, day) - 1) / DAYS_PER_SEASON) % SEASON_IDS.length;
}

/** Season for a 1-based day count. */
export function seasonOf(day: number): Season {
  return SEASON_IDS[seasonIndex(day)];
}

/** 1-based day within the current season. */
export function dayInSeason(day: number) {
  return ((Math.max(1, day) - 1) % DAYS_PER_SEASON) + 1;
}

/** The first day (1-based count) of `season` in the same year as `day`. */
export function firstDayOf(season: Season, day: number) {
  const yearStart = Math.floor((Math.max(1, day) - 1) / (DAYS_PER_SEASON * 4)) * DAYS_PER_SEASON * 4 + 1;
  return yearStart + SEASON_IDS.indexOf(season) * DAYS_PER_SEASON;
}

export interface SeasonMoment {
  season: Season;
  /** The season blending out (the same as `season` once the blend is done). */
  from: Season;
  /** 0 = still looks like `from`, 1 = fully `season`. Smoothed. */
  blend: number;
  /** How far through the season we are, 0..1. */
  progress: number;
}

const smooth01 = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};

/** Where the calendar stands at (day, hour). The very first day of a game starts fully in spring. */
export function seasonMoment(day: number, hour: number): SeasonMoment {
  const i = seasonIndex(day);
  const season = SEASON_IDS[i];
  const hoursIn = (dayInSeason(day) - 1) * 24 + hour;
  const first = day <= 1;
  return {
    season,
    from: first ? season : SEASON_IDS[(i + 3) % 4],
    blend: first ? 1 : smooth01(hoursIn / SEASON_BLEND_HOURS),
    progress: Math.min(1, hoursIn / (DAYS_PER_SEASON * 24)),
  };
}

/** Sunrise and sunset at (day, hour), easing between seasons over the blend. */
export function daylight(day: number, hour: number) {
  const m = seasonMoment(day, hour);
  const a = SEASONS[m.from];
  const b = SEASONS[m.season];
  return { sunrise: a.sunrise + (b.sunrise - a.sunrise) * m.blend, sunset: a.sunset + (b.sunset - a.sunset) * m.blend };
}

/** True between sunset and sunrise (for the clock icon and the like). */
export function isNightAt(day: number, hour: number) {
  const { sunrise, sunset } = daylight(day, hour);
  return hour < sunrise - 0.25 || hour >= sunset + 0.25;
}

/** Growth multiplier for pots, beds or seed trees at this point in the calendar. */
export function growthRate(kind: keyof SeasonDef['growth'], day: number, hour: number, rain = 0) {
  const m = seasonMoment(day, hour);
  const a = SEASONS[m.from].growth[kind];
  const b = SEASONS[m.season].growth[kind];
  const rate = a + (b - a) * m.blend;
  return kind === 'beds' && rain > 0.25 ? rate + RAIN_BED_BONUS : rate;
}
