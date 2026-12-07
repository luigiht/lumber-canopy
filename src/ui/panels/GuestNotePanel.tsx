'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { collectGuestGift } from '@/game/actions';
import { GUEST_DEFS } from '@/config/guests';
import { itemDef, type ItemId } from '@/game/items';
import { Dialog } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import ui from '../ui.module.css';

/** The thank-you note and gift a guest left on the guest bedroom's chest (and, after a first stay, where their keepsake is). */
export function GuestNotePanel() {
  const gift = useGame((s) => s.guests.gift);
  if (!gift) return null;
  const def = GUEST_DEFS[gift.from];
  const item = itemDef(gift.item as ItemId);

  return (
    <Dialog title="Thank-you gift" onClose={() => useGame.setState({ panel: null })}>
      <p className={ui.letter}>
        {t(def.note)}
        <span className={ui.signature}>{def.name}</span>
      </p>
      <p className={ui.p}>
        {t('Wrapped in brown paper:')} <ItemIcon icon={item.icon} /> {gift.amount} × {item.name}
      </p>
      {gift.keepsake && <p className={ui.note}>{t(def.keepsakeText)}</p>}
      <div className={ui.row}>
        <button className={`${ui.text} ${ui.primary}`} onClick={collectGuestGift} autoFocus>
          {t('Take the gift')}
        </button>
      </div>
    </Dialog>
  );
}
