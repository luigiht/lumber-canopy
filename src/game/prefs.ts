import { useGame, type Prefs } from './store';

/*
 * Player preferences kept in this browser: reduced weather effects and the sound volume. They are
 * per device (like the language), not part of the saved game.
 */

const KEY = 'lc.prefs';

function apply(prefs: Prefs) {
  const engine = useGame.getState().engine;
  engine?.setReducedWeather(prefs.reducedWeather);
  engine?.setVolume(prefs.volume);
}

export function loadPrefs() {
  let prefs = useGame.getState().prefs;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Prefs> | null;
    if (raw && typeof raw === 'object') {
      prefs = {
        reducedWeather: raw.reducedWeather === true,
        volume: Number.isFinite(Number(raw.volume)) ? Math.max(0, Math.min(1, Number(raw.volume))) : prefs.volume,
      };
    }
  } catch {
    // Storage blocked or unreadable: the defaults.
  }
  useGame.setState({ prefs });
  apply(prefs);
}

export function setPrefs(change: Partial<Prefs>) {
  const prefs = { ...useGame.getState().prefs, ...change };
  useGame.setState({ prefs });
  apply(prefs);
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Not saved; still used for this visit.
  }
}
