'use client';

import { t } from '@/i18n';
import { useGame } from '@/game/store';
import ui from './ui.module.css';

/** The canoe trip's fade: dark while the scene changes from the valley to the lake (or back). */
export function TripOverlay() {
  const trip = useGame((s) => s.trip);
  if (!trip) return null;
  return (
    <div className={`${ui.tripOverlay} ${trip.phase === 'clearing' ? ui.clearing : ''}`} role="status" aria-live="polite">
      <span className={ui.heading}>{trip.to === 'lake' ? t('Drifting downstream…') : t('Paddling home…')}</span>
    </div>
  );
}
