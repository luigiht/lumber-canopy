'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { itemDef, parsePlantItem, type ItemId } from '@/game/items';
import { feedBird } from '@/game/actions';
import { Dialog } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import ui from '../ui.module.css';

/** The visiting bird: feed it a seed and it brings back a gift. */
export function BirdPanel() {
  const busy = useGame((s) => s.birdBusy);
  const inventory = useGame((s) => s.inventory);
  const seeds = Object.keys(inventory).filter((id) => parsePlantItem(id)?.kind === 'seed' && inventory[id] > 0) as ItemId[];

  return (
    <Dialog title={t('Visiting bird')} onClose={() => useGame.setState({ panel: null })}>
      <p className={ui.p}>
        {t('A little bird hops about, watching your pockets. Feed it a seed and it will fly off and bring you something back. Rarer seeds tempt rarer gifts.')}
      </p>
      {busy ? (
        <p className={`${ui.p} ${ui.good}`} role="status">
          {t('Off to find you something…')}
        </p>
      ) : seeds.length === 0 ? (
        <p className={ui.p}>{t('You have no seeds. Pick some from the broadleaf trees, or fish for bottles in the river.')}</p>
      ) : (
        <ul className={ui.list}>
          {seeds.map((id) => (
            <li key={id} className={ui.spread}>
              <span>
                <ItemIcon icon={itemDef(id).icon} /> {itemDef(id).name} × {inventory[id]}
              </span>
              <button className={`${ui.text} ${ui.primary}`} onClick={() => feedBird(id)}>
                {t('Feed')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
