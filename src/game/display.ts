import { useGame, type Display } from './store';

/*
 * Brightness and text size. There are no display settings any more, so the game always uses the
 * defaults; a choice saved in this browser by an older version is cleared so it can't linger.
 */

const KEY = 'lc.display';
/** Weather preferences from an older version (reduced effects, sound volume); no longer used. */
const OLD_PREFS = 'lc.prefs';

function applyDisplay(display: Display) {
  useGame.getState().engine?.setBrightness(display.brightness);
  document.documentElement.style.setProperty('--text-scale', String(display.textScale));
}

export function loadDisplay() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(OLD_PREFS);
  } catch {
    // Storage blocked: nothing saved to clear.
  }
  applyDisplay(useGame.getState().display);
}
