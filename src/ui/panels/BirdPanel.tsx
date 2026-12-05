'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { feedBird } from '@/game/actions';
import { Dialog } from '../Dialog';
import { SeedFeedList } from './SeedFeedList';
import ui from '../ui.module.css';

/** The visiting bird: feed it a seed and it brings back a gift. */
export function BirdPanel() {
  const busy = useGame((s) => s.birdBusy);

  return (
    <Dialog title={t('Visiting bird')} onClose={() => useGame.setState({ panel: null })}>
      <p className={ui.p}>
        {t('A little bird hops about, watching your pockets. Feed it a seed and it will fly off and bring you something back. Rarer seeds tempt rarer gifts.')}
      </p>
      {busy ? (
        <p className={`${ui.p} ${ui.good}`} role="status">
          {t('Off to find you something…')}
        </p>
      ) : (
        <SeedFeedList onFeed={feedBird} empty={t('You have no seeds. Pick some from the broadleaf trees, or fish for bottles in the river.')} />
      )}
    </Dialog>
  );
}
