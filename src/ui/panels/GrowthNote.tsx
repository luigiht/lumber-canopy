'use client';

import { t } from '@/i18n';
import ui from '../ui.module.css';

/** One line on how the season (and rain) is treating the plants: faster, as usual, or slower. Nothing ever dies. */
export function GrowthNote({ rate, raining = false }: { rate: number; raining?: boolean }) {
  const pct = Math.round(rate * 100);
  let text: string;
  if (raining) text = t('The rain is watering the beds: growing at {n}% speed.', { n: pct });
  else if (rate > 1.04) text = t('A good season for growing: {n}% speed.', { n: pct });
  else if (rate < 0.96) text = t('Growing more slowly in the cold: {n}% speed. Nothing will wilt.', { n: pct });
  else return null;
  return <p className={ui.note}>{text}</p>;
}
