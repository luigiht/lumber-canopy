'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { declineGuest, welcomeGuest } from '@/game/actions';
import { GUEST_DEFS } from '@/config/guests';
import { Dialog } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import ui from '../ui.module.css';

/** A traveller at the porch, asking for a bed for the night: welcome them in, or not tonight. */
export function GuestPanel() {
  const g = useGame((s) => s.guests);
  if (g.phase !== 'asking' || !g.id) return null;
  const def = GUEST_DEFS[g.id];
  const close = () => useGame.setState({ panel: null });

  return (
    <Dialog title={t('{name}, {role}', { name: def.name, role: t(def.role).toLowerCase() })} onClose={close}>
      <p className={ui.p}>
        <ItemIcon icon={def.icon} /> {t(def.blurb)}
      </p>
      <p className={ui.letter}>“{t(def.ask)}”</p>
      <p className={ui.note}>{t('Guests sleep in the guest bedroom and set off at dawn, leaving a little something in thanks.')}</p>
      <div className={ui.row}>
        <button className={`${ui.text} ${ui.primary}`} onClick={welcomeGuest} autoFocus>
          {t('Welcome in')}
        </button>
        <button className={ui.text} onClick={declineGuest}>
          {t('Not tonight')}
        </button>
      </div>
    </Dialog>
  );
}
