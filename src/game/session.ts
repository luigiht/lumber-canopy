import { t } from '@/i18n';
import { useGame, progressOf, NO_BUILD } from './store';
import { newGameState, normalizeSave, type SaveState } from './save';
import { TOOL_STATS, levelIndex } from './tools';
import { isFriend } from './otter';
import { accounts, AccountError, cleanName, type Account } from '@/services/account';
import { toast } from './actions';
import type { Engine } from '@/engine/Engine';

/* Accounts, loading and saving. Screens call these; the game never calls the account service directly. */

const get = useGame.getState;
const set = useGame.setState;

/** Progress made while waiting for email confirmation, kept in this browser until first sign-in. */
const PENDING = 'lc.pending';
/** Latest save for an online account, kept locally so closing the tab never loses progress. */
const backupKey = (id: string) => `lc.backup.${id}`;
/** A random id for this browser, stamped on each save to tell devices apart. */
const DEVICE_KEY = 'lc.device';
let deviceId = '';
function thisDevice() {
  if (deviceId) return deviceId;
  deviceId = readJSON<string>(DEVICE_KEY) ?? '';
  if (!deviceId) {
    deviceId = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    writeJSON(DEVICE_KEY, deviceId);
  }
  return deviceId;
}

function readJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked or full: the online save still happens.
  }
}

const newer = (a: SaveState | null, b: SaveState | null) => {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(b.savedAt) > Date.parse(a.savedAt) ? b : a;
};

export const errorText = (e: unknown) =>
  // Account messages are fixed English sentences, translated here for the player.
  e instanceof AccountError ? t(e.message) : t('Something went wrong. Please try again.');

/** Checks for a signed-in player on this device and shows the right first screen. */
export async function initSession() {
  try {
    const account = await accounts().current();
    if (account) return await loadAccount(account);
  } catch {
    // Fall through to the start screen.
  }
  set({ screen: 'start' });
}

async function loadAccount(account: Account) {
  const svc = accounts();
  const backup = svc.mode === 'supabase' ? normalizeSave(readJSON(backupKey(account.id))) : null;
  let save: SaveState | null;
  try {
    save = newer(await svc.loadProgress(), backup);
  } catch (e) {
    // Offline: carry on from this browser's copy; it syncs to the account once the connection is back.
    if (!backup) throw e;
    save = backup;
  }
  set({ account, playerName: account.name, pendingEmail: null, loaded: save, screen: save ? 'welcome' : 'goal' });
}

export async function signUp(name: string, email: string, password: string) {
  const res = await accounts().signUp(cleanName(name), email, password);
  if (res.needsConfirmation) {
    set({ pendingEmail: email.trim().toLowerCase(), playerName: cleanName(name), loaded: null, screen: 'confirm' });
    return;
  }
  set({ account: res.account, playerName: res.account?.name ?? cleanName(name), loaded: null, screen: 'goal' });
}

export async function signIn(email: string, password: string) {
  await signInWith(await accounts().signIn(email, password));
}

async function signInWith(account: Account) {
  const svc = accounts();
  // First sign-in after confirming: bring over what they played while waiting.
  const pending = readJSON<{ email: string; state: SaveState }>(PENDING);
  if (pending && pending.email === account.email.toLowerCase()) {
    const existing = await svc.loadProgress();
    if (!existing) await svc.saveProgress(pending.state);
    writeJSON(PENDING, null);
  }
  await loadAccount(account);
}

export async function requestPasswordReset(email: string) {
  await accounts().requestPasswordReset(email);
}

// ---- Email confirmation -----------------------------------------------------------------------

/** Sends the confirmation link again to the signed-in or waiting-to-confirm email. */
export async function resendConfirmation() {
  const email = get().account?.email ?? get().pendingEmail;
  if (!email) throw new AccountError('unknown', 'There’s no email to confirm.');
  await accounts().resendConfirmation(email);
}

/**
 * Asks the provider whether the email is confirmed now. A signed-in account is re-read. A player
 * still waiting to confirm has no session, so we look for one the confirmation link may have
 * started in this browser, then sign in with their password (which only works once confirmed).
 */
export async function checkEmailConfirmed(password?: string): Promise<boolean> {
  const svc = accounts();
  const s = get();
  if (s.account) {
    const account = await svc.refresh();
    if (!account) return false;
    set({ account });
    return account.emailConfirmed;
  }
  if (!s.pendingEmail) return false;
  let account = await svc.current();
  if (!account && password) {
    try {
      account = await svc.signIn(s.pendingEmail, password);
    } catch (e) {
      if (e instanceof AccountError && e.code === 'not_confirmed') return false;
      throw e;
    }
  }
  if (!account) return false;
  await adoptAccount(account);
  return true;
}

/** The waiting player just confirmed: move what they played into the account. */
async function adoptAccount(account: Account) {
  if (get().screen !== 'playing') {
    await signInWith(account);
    return;
  }
  // Mid-game: keep playing the current game and save it to the new account.
  writeJSON(PENDING, null);
  set({ account, playerName: account.name, pendingEmail: null });
  await saveNow();
  toast(t('Email confirmed. Your game is now saved to your account.'), 'good');
}

/**
 * The engine the current game was restored into. Saves come only from this engine. An engine made
 * later (the game remounting, as Fast Refresh does in development) starts with an empty valley:
 * saving from it would pair the player's items with an unbuilt cabin and greenhouse and day 1.
 */
let playingEngine: Engine | null = null;

/** Starts play: a fresh game (taxi intro) or the loaded save. */
export function startPlaying() {
  const s = get();
  const engine = s.engine;
  if (!engine) return;
  playingEngine = engine;
  const save = s.loaded ?? newGameState();
  startPlayClock(save.playSeconds ?? 0);
  const where = accounts().mode === 'supabase' && !s.pendingEmail ? 'account' : 'browser';
  // The store's clock starts at the save's, so the growth clocks don't count the jump as time passed.
  set({ ...progressOf(save), elapsed: save.clock.elapsed, screen: 'playing', loaded: null, newerSave: null, lastSave: s.loaded ? { at: save.savedAt, where } : null });
  engine.setTool(save.selectedTool);
  engine.setBuildSpeed(TOOL_STATS.hammer.buildSpeed[levelIndex(save.tools.hammer)]);
  engine.setGate(!save.tutorial.done);
  // A restored engine re-reports both builds. Clearing them first makes that the first report after
  // load, so a cabin (or greenhouse) saved as built isn't celebrated again on every sign-in.
  const restore = (from: Parameters<Engine['restore']>[0]) => {
    set({ build: NO_BUILD, greenhouseBuild: NO_BUILD, spireHouseBuild: NO_BUILD });
    engine.restore(from);
  };
  if (save.arrived) restore(save);
  else {
    if (save.clock.elapsed > 0) restore({ ...save, player: null });
    engine.playArrival();
  }
  // A befriended otter turns up right beside you.
  if (isFriend(save.otter.feeds)) engine.setOtterFriend(true);
  startAutosave();
}

/**
 * The game is being torn down and `engine` is about to be disposed. Saves one last time from it (the
 * save is built straight away, before the engine goes), then returns to loading, so nothing saves
 * again until a save has been restored into the next engine.
 */
export function endPlaying(engine: Engine) {
  if (engine === playingEngine) {
    void saveNow();
    playingEngine = null;
  }
  if (get().screen === 'playing') set({ screen: 'loading', newerSave: null });
}

/** The taxi has gone: the player is here and the controls tutorial begins. */
export function onArrivalDone() {
  set({ arrived: true });
  requestSave(0);
}

// ---- Saving -----------------------------------------------------------------------------------

export function buildSave(): SaveState | null {
  const s = get();
  if (!s.engine || s.engine !== playingEngine) return null;
  const { inventory, coins, tools, selectedTool, pots, nextPotId, decor, rocks, compost, compostLevel, seedTrees, growth, field, greenhouse, spireHouse, cabinUpgrade, arrived, tutorial, stats, otter, bird, wildlife, guests, canoe, journal } = s;
  return {
    version: 1,
    inventory,
    coins,
    tools,
    selectedTool,
    pots,
    nextPotId,
    decor,
    rocks,
    compost,
    compostLevel,
    seedTrees,
    growth,
    field,
    greenhouse,
    spireHouse,
    cabinUpgrade,
    arrived,
    tutorial,
    stats,
    otter,
    bird,
    wildlife,
    guests,
    canoe,
    journal,
    ...s.engine.snapshot(),
    savedAt: new Date().toISOString(),
    playSeconds: Math.round(playedSeconds()),
    device: thisDevice(),
  };
}

// ---- Time played --------------------------------------------------------------------------------

/** Seconds played before this session, plus time banked while the tab was visible. */
let playBank = 0;
/** When the current visible stretch began (performance.now), or null while hidden. */
let playSince: number | null = null;

function startPlayClock(seconds: number) {
  playBank = seconds;
  playSince = document.visibilityState === 'visible' ? performance.now() : null;
}

function pausePlayClock() {
  if (playSince === null) return;
  playBank += (performance.now() - playSince) / 1000;
  playSince = null;
}

function resumePlayClock() {
  if (playSince === null && get().screen === 'playing') playSince = performance.now();
}

/** Real time played so far, in seconds. */
export function playedSeconds() {
  return playBank + (playSince === null ? 0 : (performance.now() - playSince) / 1000);
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving: Promise<void> | null = null;

/** Saves soon, batching bursts of changes into one write. */
export function requestSave(delay = 1200) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void saveNow(), delay);
}

export async function saveNow() {
  clearTimeout(saveTimer);
  const s = get();
  // Paused while the player decides between this game and a newer one from another device.
  if (s.screen !== 'playing' || s.newerSave) return;
  const state = buildSave();
  if (!state) return;
  if (s.pendingEmail) {
    writeJSON(PENDING, { email: s.pendingEmail, state });
    set({ lastSave: { at: state.savedAt, where: 'browser' } });
    return;
  }
  if (!s.account) return;
  const svc = accounts();
  // Always keep a copy in this browser first, so closing the tab or losing the connection loses nothing.
  if (svc.mode === 'supabase') writeJSON(backupKey(s.account.id), state);
  if (svc.mode === 'supabase' && !navigator.onLine) {
    set({ saving: 'offline', lastSave: { at: state.savedAt, where: 'browser' } });
    return;
  }
  if (saving) await saving;
  set({ saving: 'saving' });
  saving = svc
    .saveProgress(state)
    .then(() => set({ saving: 'idle', lastSave: { at: state.savedAt, where: svc.mode === 'supabase' ? 'account' : 'browser' } }))
    .catch((e) => {
      // Kept in this browser; the next save (within seconds) tries the account again.
      const offline = !navigator.onLine;
      if (!offline && get().saving !== 'error') toast(errorText(e), 'warn');
      set({ saving: offline ? 'offline' : 'error', lastSave: { at: state.savedAt, where: 'browser' } });
    })
    .finally(() => {
      saving = null;
    });
  await saving;
}

/**
 * Looks for a newer save made on another device (another browser signed in to the same account).
 * If there is one, saving pauses and the player chooses which game to keep, so neither device
 * silently overwrites the other.
 */
export async function checkOtherDevices() {
  const s = get();
  const svc = accounts();
  if (s.screen !== 'playing' || !s.account || svc.mode !== 'supabase' || s.newerSave) return;
  let remote: SaveState | null;
  try {
    remote = await svc.loadProgress();
  } catch {
    return; // Offline: check again later.
  }
  const mine = get().lastSave?.at;
  if (!remote?.device || remote.device === thisDevice() || !mine) return;
  if (Date.parse(remote.savedAt) > Date.parse(mine)) set({ newerSave: remote });
}

/** Leaves this game for the newer one from another device (reloads to its welcome-back screen). */
export function loadNewerSave() {
  const id = get().account?.id;
  // This browser's backup is older; drop it so the account's save is the one that loads.
  if (id) writeJSON(backupKey(id), null);
  window.location.reload();
}

/** Keeps playing this game and saves it over the other device's. */
export function keepThisGame() {
  set({ newerSave: null });
  void saveNow();
}

/** Progress fields: any change to one of these is saved within a couple of seconds. */
/**
 * Progress that triggers a save soon after it changes. The growth clocks are left out: like the game
 * clock they tick several times a second, which would keep pushing that save back; they're saved with
 * every other save, every few seconds, and when the tab is hidden or closed.
 */
const PROGRESS_KEYS = (Object.keys(progressOf(newGameState())) as (keyof ReturnType<typeof progressOf>)[]).filter((k) => k !== 'growth');

let autosaveStarted = false;

/**
 * Keeps the game saved constantly: soon after every change of progress, every few seconds for the
 * player's position and the clock, and whenever the tab is hidden, closed or comes back online.
 */
function startAutosave() {
  if (autosaveStarted) return;
  autosaveStarted = true;
  useGame.subscribe((s, prev) => {
    if (s.screen === 'playing' && PROGRESS_KEYS.some((k) => s[k] !== prev[k])) requestSave(1500);
  });
  setInterval(() => void saveNow(), 10_000);
  setInterval(() => void checkOtherDevices(), 60_000);
  const flush = () => void saveNow();
  window.addEventListener('pagehide', flush);
  // Back online: first make sure no other device saved meanwhile, then sync this browser's game.
  window.addEventListener('online', () => {
    void checkOtherDevices().then(() => saveNow());
  });
  window.addEventListener('offline', () => {
    if (accounts().mode === 'supabase' && get().account) set({ saving: 'offline' });
  });
  window.addEventListener('focus', () => void checkOtherDevices());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      // Hidden time doesn't count as played; bank it before the save.
      pausePlayClock();
      flush();
    } else {
      resumePlayClock();
      void checkOtherDevices();
    }
  });
}

// ---- Leaving ----------------------------------------------------------------------------------

export async function signOut() {
  await saveNow();
  await accounts().signOut();
  window.location.reload();
}

/**
 * Deletes the account, profile and progress. Before the email is confirmed there's no signed-in
 * account to remove online, so only the progress kept in this browser is deleted.
 */
export async function deleteAccount() {
  const id = get().account?.id;
  if (id) await accounts().deleteAccount();
  if (id) writeJSON(backupKey(id), null);
  writeJSON(PENDING, null);
  window.location.href = '/game';
}

/** Leaves the confirmation wait and plays now; saves stay in this browser until they sign in. */
export function playWhileUnconfirmed() {
  set({ loaded: normalizeSave(readJSON<{ state: SaveState }>(PENDING)?.state), screen: 'goal' });
}

export function backToStart() {
  set({ screen: 'start', pendingEmail: null });
}
