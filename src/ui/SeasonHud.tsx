'use client';

import { useEffect, useRef } from 'react';
import { toast } from '@/game/actions';
import { useGame } from '@/game/store';
import { WEATHER, seasonOf, type Season, type WeatherKind } from '@/config/seasons';
import { t } from '@/i18n';
import { ItemIcon } from './ItemIcon';
import type { PixelIconName } from './pixelIcons';
import styles from './hud.module.css';

const SEASON_ICON: Record<Season, PixelIconName> = { Spring: 'spring', Summer: 'summer', Autumn: 'autumn', Winter: 'winter' };

/** Clear skies show nothing; the clock's sun or moon already says it. */
const WEATHER_ICON: Partial<Record<WeatherKind, PixelIconName>> = {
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
 * "Autumn · Day 45" with the season's icon, and the weather's icon when it isn't clear. The day is the
 * total since the game began (it never starts over with a season), like the welcome-back summary.
 */
export function SeasonLabel({ day }: { day: number }) {
  const weather = useGame((s) => s.weather);
  const season = seasonOf(day);
  const icon = WEATHER_ICON[weather];
  const weatherName = t(WEATHER[weather].label);
  return (
    <span className={styles.calendar}>
      <ItemIcon icon={SEASON_ICON[season]} /> {t('{season} · Day {day}', { season: t(season), day })}
      {icon && (
        <span className={styles.weather} title={weatherName} aria-label={weatherName} role="img">
          <ItemIcon icon={icon} />
        </span>
      )}
    </span>
  );
}

const GREETING: Record<Season, string> = {
  Spring: 'Spring has come to the valley. Blossom on the trees, and plants grow faster.',
  Summer: 'Summer is here: long, warm days by the river.',
  Autumn: 'Autumn arrives. The leaves turn, and the evenings draw in.',
  Winter: 'Winter settles over the valley. Light the fire and watch the snow.',
};

/** When a new season begins during play (not when a game loads), says so in the notifications on the right. */
export function SeasonNotice({ day }: { day: number }) {
  const season = seasonOf(day);
  const last = useRef<Season | null>(null);
  useEffect(() => {
    if (last.current && last.current !== season) toast(t(GREETING[season]), 'rare');
    last.current = season;
  }, [season]);
  return null;
}
