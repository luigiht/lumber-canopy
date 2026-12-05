'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { feedWildlife } from '@/game/actions';
import { WILDLIFE_DEFS } from '@/config/wildlife';
import { Dialog } from '../Dialog';
import { SeedFeedList } from './SeedFeedList';
import ui from '../ui.module.css';

/** The season's visitor: feed it a seed and it leaves a small gift (and fills its journal page). */
export function WildlifePanel() {
  const id = useGame((s) => s.wildlifeHere);
  const busy = useGame((s) => s.wildlifeBusy);
  if (!id) return null;
  const def = WILDLIFE_DEFS[id];

  return (
    <Dialog title={t(def.name)} onClose={() => useGame.setState({ panel: null })}>
      <p className={ui.p}>{t(def.blurb)}</p>
      <p className={ui.note}>{t('Feed it a seed and it may leave you something in thanks. Rarer seeds tempt rarer gifts.')}</p>
      {busy ? (
        <p className={`${ui.p} ${ui.good}`} role="status">
          {t('Eating…')}
        </p>
      ) : (
        <SeedFeedList onFeed={feedWildlife} empty={t('You have no seeds. Pick some from the broadleaf trees, or fish for bottles in the river.')} />
      )}
    </Dialog>
  );
}
