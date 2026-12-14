'use client';

import { t } from '@/i18n';
import { useGame } from '@/game/store';
import ui from './ui.module.css';

/** The canoe trip's fade: dark while the scene changes from the valley to the lake (or back), with a notice while the lake is first made. */
export function TripOverlay() {
  const trip = useGame((s) => s.trip);
  if (!trip) return null;
  return (
    <div className={`${ui.tripOverlay} ${trip.phase === 'clearing' ? ui.clearing : ''}`} role="status" aria-live="polite">
      <span className={ui.heading}>{trip.to === 'lake' ? t('Drifting downstream…') : t('Paddling home…')}</span>
      {/* The first trip to the lake takes a moment while it's made: ripples spread to show it's working. */}
      {trip.loading && (
        <span className={ui.tripLoading} aria-label={t('Loading the lake')}>
          <span />
          <span />
          <span />
        </span>
      )}
    </div>
  );
}
