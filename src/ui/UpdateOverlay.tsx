'use client';

import { useEffect, useState } from 'react';
import { newVersionAvailable } from '@/lib/updateCheck';
import { saveNow } from '@/game/session';
import hud from './hud.module.css';
import ui from './ui.module.css';
import { useT } from '@/i18n';

const CHECK_MS = 2 * 60_000;

/**
 * Once the game has been deployed since this tab opened, covers the page and asks for a reload, so
 * nobody keeps playing (and saving) with an old version. Checked when the tab comes back into view
 * or focus, and every couple of minutes. The game is saved as soon as the update is found, and again
 * just before reloading.
 */
export function UpdateOverlay() {
  const [available, setAvailable] = useState(false);
  const [reloading, setReloading] = useState(false);
  const t = useT();

  useEffect(() => {
    if (available) return;
    let live = true;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      void newVersionAvailable().then((yes) => {
        if (!live || !yes) return;
        setAvailable(true);
        void saveNow();
      });
    };
    const interval = setInterval(check, CHECK_MS);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);
    return () => {
      live = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('online', check);
    };
  }, [available]);

  if (!available) return null;

  const reload = async () => {
    setReloading(true);
    try {
      await saveNow();
    } finally {
      window.location.reload();
    }
  };

  return (
    <div className={`${hud.backdrop} ${ui.updateBackdrop}`}>
      <div
        className={`${hud.panel} ${ui.updatePanel}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="update-title"
        aria-describedby="update-text"
      >
        <h2 id="update-title" className={ui.heading}>
          {t('A new version is ready')}
        </h2>
        <p id="update-text" className={ui.p}>
          {t('Lumber & Canopy has been updated. Your game is saved, so reload to keep playing with the latest version.')}
        </p>
        <button className={`${ui.text} ${ui.primary}`} onClick={() => void reload()} disabled={reloading} autoFocus>
          {reloading ? t('Reloading…') : t('Reload now')}
        </button>
      </div>
    </div>
  );
}
