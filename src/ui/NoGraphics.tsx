'use client';

import hud from './hud.module.css';
import ui from './ui.module.css';
import { useT } from '@/i18n';

/** Shown instead of the game when the browser can't start WebGL, so the page explains itself rather than crashing. */
export function NoGraphics() {
  const t = useT();
  return (
    <div className={`${hud.backdrop} ${ui.updateBackdrop}`}>
      <div className={`${hud.panel} ${ui.updatePanel}`} role="alertdialog" aria-modal="true" aria-labelledby="nogl-title" aria-describedby="nogl-text">
        <h2 id="nogl-title" className={ui.heading}>
          {t('The valley couldn’t load')}
        </h2>
        <p id="nogl-text" className={ui.p}>
          {t('Your browser couldn’t start 3D graphics (WebGL). Close other tabs or fully restart the browser, then reload. If it keeps happening, check that hardware acceleration is turned on.')}
        </p>
        <button className={`${ui.text} ${ui.primary}`} onClick={() => window.location.reload()} autoFocus>
          {t('Reload now')}
        </button>
      </div>
    </div>
  );
}
