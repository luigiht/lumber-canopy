'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { SPEEDS, useGame } from '@/game/store';
import { checkEmailConfirmed, deleteAccount, errorText, resendConfirmation, signOut } from '@/game/session';
import { timeAgo } from './GameHud';
import { accounts } from '@/services/account';
import styles from './hud.module.css';
import ui from './ui.module.css';
import { ItemIcon } from './ItemIcon';
import { useTouchLayout } from './useTouchLayout';
import { LanguageSelect } from './ScreenFooter';
import { t } from '@/i18n';
import { CONTROLS, TOUCH_CONTROLS } from '@/config/controls';
import { setPrefs } from '@/game/prefs';
import { SEASON_IDS, WEATHER, WEATHER_KINDS, seasonOf, type Season, type WeatherKind } from '@/config/seasons';

interface Section {
  id: string;
  title: string;
  content: ReactNode;
}

/** A labelled row inside a settings section. */
export function SettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.settingRow}>
      <span className={styles.settingLabel}>{t(label)}</span>
      <div className={styles.settingControl}>{children}</div>
    </div>
  );
}

function formatHour(h: number) {
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function TimeSettings() {
  const { engine, hour, speedIndex } = useGame();
  return (
    <>
      <SettingRow label="Speed">
        <div className={styles.segmented} role="group" aria-label={t('Time speed')}>
          {SPEEDS.map((s, i) => (
            <button
              key={s.label}
              className={i === speedIndex ? styles.active : undefined}
              aria-pressed={i === speedIndex}
              aria-label={i === 0 ? t('Pause time') : t('Speed {speed}', { speed: s.label })}
              onClick={() => {
                engine?.setSpeed(s.hoursPerSec);
                useGame.setState({ speedIndex: i });
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
      </SettingRow>
      <SettingRow label={t('Time of day · {time}', { time: formatHour(hour) })}>
        <input
          className={styles.slider}
          type="range"
          min={0}
          max={24}
          step={0.05}
          value={hour}
          aria-label={t('Time of day')}
          onChange={(e) => engine?.setHour(Number(e.target.value))}
        />
      </SettingRow>
    </>
  );
}

const RESEND_COOLDOWN = 60;

/** Shows whether the email is confirmed, with ways to resend the link and check again. */
function EmailStatus() {
  const account = useGame((s) => s.account);
  const pendingEmail = useGame((s) => s.pendingEmail);
  const [busy, setBusy] = useState<'resend' | 'check' | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: 'good' | 'warn' | 'error' } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  // Check quietly when settings open, so the status shown is fresh.
  const unconfirmed = accounts().confirmsEmail && (!!pendingEmail || (!!account && !account.emailConfirmed));
  useEffect(() => {
    if (unconfirmed) checkEmailConfirmed().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!accounts().confirmsEmail) return null;
  const email = account?.email ?? pendingEmail;
  if (!email) return null;
  const confirmed = !!account?.emailConfirmed;
  // Waiting players have no session, so checking needs their password to try signing in.
  const needsPassword = !account;

  const resend = async () => {
    setBusy('resend');
    setMessage(null);
    try {
      await resendConfirmation();
      setCooldown(RESEND_COOLDOWN);
      setMessage({ text: t('We sent a new confirmation link to {email}. Check your spam folder too.', { email }), tone: 'good' });
    } catch (e) {
      setMessage({ text: errorText(e), tone: 'error' });
    }
    setBusy(null);
  };

  const check = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy('check');
    setMessage(null);
    try {
      const ok = await checkEmailConfirmed(needsPassword ? password : undefined);
      if (ok) setPassword('');
      setMessage(
        ok
          ? { text: t('Your email is confirmed.'), tone: 'good' }
          : {
              text:
                needsPassword && !password
                  ? t('Not confirmed in this browser yet. If you used the link elsewhere, enter your password to check.')
                  : t('Not confirmed yet. Open the link in the email we sent, then check again.'),
              tone: 'warn',
            },
      );
    } catch (err) {
      setMessage({ text: errorText(err), tone: 'error' });
    }
    setBusy(null);
  };

  return (
    <>
      {/* The status itself shows as "(Not confirmed)" next to the email address above. */}
      {!confirmed && (
        <>
          {needsPassword && (
            <form className={ui.field} onSubmit={(e) => void check(e)}>
              <label className={ui.note} htmlFor="confirm-password">
                {t('Password (to check after confirming on another device)')}
              </label>
              <input
                id="confirm-password"
                className={ui.input}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </form>
          )}
          <div className={ui.row}>
            <button className={ui.text} onClick={() => void check()} disabled={!!busy}>
              {busy === 'check' ? t('Checking…') : t('Check again')}
            </button>
            <button className={ui.text} onClick={() => void resend()} disabled={!!busy || cooldown > 0}>
              {busy === 'resend' ? t('Sending…') : cooldown > 0 ? t('Resend in {n}s', { n: cooldown }) : t('Resend email')}
            </button>
          </div>
        </>
      )}
      {message && (
        <p className={message.tone === 'error' ? ui.error : `${ui.note} ${ui[message.tone]}`} role="status">
          {message.text}
        </p>
      )}
    </>
  );
}

/** When the game was last saved, and where. Saving is automatic, so there's no button for it. */
function SaveStatus() {
  const lastSave = useGame((s) => s.lastSave);
  const saving = useGame((s) => s.saving);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);
  const vars = lastSave
    ? { when: timeAgo(lastSave.at, now), time: new Date(lastSave.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }
    : null;
  return (
    <p className={ui.note} aria-live="polite">
      {saving === 'saving'
        ? t('Saving…')
        : saving === 'offline' && vars
          ? t('You’re offline. Saved {when} in this browser; it syncs to your account as soon as you’re back online.', vars)
          : vars
            ? lastSave?.where === 'account'
              ? t('Saved {when} ({time}) to your account, so you can carry on from any device.', vars)
              : t('Saved {when} ({time}) in this browser only.', vars)
            : t('Not saved yet.')}
    </p>
  );
}

function AccountSettings() {
  const account = useGame((s) => s.account);
  const pendingEmail = useGame((s) => s.pendingEmail);
  const name = useGame((s) => s.playerName);
  const saving = useGame((s) => s.saving);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const local = accounts().mode === 'local';
  // Anyone who has signed up, including players still waiting to confirm their email.
  const signedUp = !!account || !!pendingEmail;
  const unconfirmed = accounts().confirmsEmail && (!!pendingEmail || (!!account && !account.emailConfirmed));

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <>
      <p className={ui.p}>
        {name}
        {(account?.email ?? pendingEmail) && <span className={ui.muted}> · {account?.email ?? pendingEmail}</span>}
        {unconfirmed && <span className={ui.warn}> {t('(Not confirmed)')}</span>}
      </p>
      {pendingEmail && !account && (
        <p className={ui.note}>
          {t('Waiting for you to confirm {email}. Your game is saved in this browser until you sign in.', { email: pendingEmail })}
        </p>
      )}
      <EmailStatus />
      <SaveStatus />
      {local && <p className={ui.note}>{t('Offline mode: your account and saves are kept in this browser.')}</p>}
      {saving === 'error' && (
        <p className={`${ui.note} ${ui.warn}`}>
          {t('Couldn’t reach your account, so the game is saved in this browser for now. We’ll keep trying.')}
        </p>
      )}
      <div className={ui.row}>
        {signedUp && (
          <>
            <button className={ui.text} onClick={() => void signOut()}>
              {t('Log out')}
            </button>
            {!confirming && (
              <button className={ui.text} onClick={() => setConfirming(true)}>
                {t('Delete account')}
              </button>
            )}
          </>
        )}
        {/* Same lettering as the buttons, without the wooden background; pushed to the right. */}
        <a className={ui.plainLink} href="/privacy" target="_blank" rel="noopener">
          {t('Privacy')}
        </a>
      </div>
      {confirming && (
        <div className={ui.card} role="alertdialog" aria-label={t('Delete account')}>
          <p className={ui.p}>
            {account
              ? t('Delete your account, profile and all your progress? This can’t be undone.')
              : t(
                  'Delete the progress saved in this browser? This can’t be undone. Your email isn’t confirmed yet, so there’s no account online to remove: to remove the sign-up itself, confirm your email, sign in and delete it here.',
                )}
          </p>
          {error && <p className={ui.error}>{error}</p>}
          <div className={ui.row}>
            <button className={ui.text} onClick={() => void remove()} disabled={busy}>
              {busy ? t('Deleting…') : t('Yes, delete everything')}
            </button>
            <button className={`${ui.text} ${ui.primary}`} onClick={() => setConfirming(false)} disabled={busy}>
              {t('Keep my account')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function ControlsHelp() {
  const touch = useTouchLayout();
  return (
    <dl className={styles.controls}>
      {(touch ? TOUCH_CONTROLS : CONTROLS).map((c) => (
        <div key={c.action} className={styles.controlRow}>
          <dt className={styles.keys}>
            {c.keys.map((k) => (
              <kbd key={k} className={styles.key}>
                {t(k)}
              </kbd>
            ))}
          </dt>
          <dd className={styles.action}>{t(c.action)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Weather effects and sound. Kept in this browser, like the language. */
function WeatherSettings() {
  const prefs = useGame((s) => s.prefs);
  return (
    <>
      <SettingRow label="Reduce weather effects">
        <div className={styles.segmented} role="group" aria-label={t('Reduce weather effects')}>
          {[false, true].map((on) => (
            <button
              key={String(on)}
              className={prefs.reducedWeather === on ? styles.active : undefined}
              aria-pressed={prefs.reducedWeather === on}
              onClick={() => setPrefs({ reducedWeather: on })}
            >
              {on ? t('On') : t('Off')}
            </button>
          ))}
        </div>
      </SettingRow>
      <p className={ui.note}>{t('Fewer raindrops and snowflakes, and no lightning flashes.')}</p>
      <SettingRow label={t('Sound · {n}%', { n: Math.round(prefs.volume * 100) })}>
        <input
          className={styles.slider}
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={prefs.volume}
          aria-label={t('Sound volume')}
          onChange={(e) => setPrefs({ volume: Number(e.target.value) })}
        />
      </SettingRow>
    </>
  );
}

/** Development builds only: jump to any season and force any weather, for testing. */
function DebugSettings() {
  const engine = useGame((s) => s.engine);
  const day = useGame((s) => s.day);
  const weather = useGame((s) => s.weather);
  return (
    <>
      <SettingRow label="Season">
        <label className={ui.langSelect}>
          <select value={seasonOf(day)} aria-label="Season" onChange={(e) => engine?.jumpToSeason(e.target.value as Season)}>
            {SEASON_IDS.map((id) => (
              <option key={id} value={id}>
                {t(id)}
              </option>
            ))}
          </select>
        </label>
      </SettingRow>
      <SettingRow label="Weather">
        <label className={ui.langSelect}>
          <select value={weather} aria-label="Weather" onChange={(e) => engine?.forceWeather(e.target.value as WeatherKind)}>
            {WEATHER_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(WEATHER[k].label)}
              </option>
            ))}
          </select>
        </label>
      </SettingRow>
      <p className={ui.note}>Development builds only. Jumping lands on the season&apos;s second day, once its colours have blended in.</p>
    </>
  );
}

/** Settings sections, in display order. Add new groups of options here. */
const SECTIONS: Section[] = [
  { id: 'time', title: 'Time', content: <TimeSettings /> },
  { id: 'weather', title: 'Weather and sound', content: <WeatherSettings /> },
  ...(process.env.NODE_ENV === 'development' ? [{ id: 'debug', title: 'Debug', content: <DebugSettings /> }] : []),
  { id: 'controls', title: 'Controls', content: <ControlsHelp /> },
  {
    id: 'language',
    title: 'Language',
    content: (
      <SettingRow label="Language">
        <LanguageSelect />
      </SettingRow>
    ),
  },
];

/** Pixel-style X drawn on a 9×9 grid so it stays crisp like the font. */
const CloseIcon = () => (
  <svg viewBox="0 0 9 9" width="18" height="18" shapeRendering="crispEdges" aria-hidden="true">
    <path
      fill="currentColor"
      d="M0 0h2v1h1v1h1v1h1V2h1V1h1V0h2v2H8v1H7v1H6v1h1v1h1v1h1v2H7V8H6V7H5V6H4v1H3v1H2v1H0V7h1V6h1V5h1V4H2V3H1V2H0z"
    />
  </svg>
);

const GearIcon = () => <ItemIcon icon="gear" />;

/** Gear button in the top-right corner that opens settings as a centred overlay. */
export function Settings() {
  const open = useGame((s) => s.settingsOpen);
  const engine = useGame((s) => s.engine);
  const gear = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const setOpen = (settingsOpen: boolean) => useGame.setState({ settingsOpen });

  useEffect(() => {
    // The scene behind the overlay should not react to keys while settings are open.
    if (engine) engine.iso.keyboardEnabled = !open;
    if (!open) return;
    panel.current?.focus();
    const gearEl = gear.current;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      gearEl?.focus();
    };
  }, [open, engine]);

  return (
    <>
      <button
        ref={gear}
        className={`${styles.panel} ${styles.gear}`}
        aria-label={t('Settings')}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(!open)}
      >
        <GearIcon />
      </button>
      {open && (
        <div className={styles.backdrop} onPointerDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div
            ref={panel}
            className={`${styles.panel} ${styles.settings}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
            tabIndex={-1}
          >
            <div className={styles.settingsHeader}>
              <h2 id="settings-title" className={styles.settingsTitle}>
                {t('Settings')}
              </h2>
              <button className={styles.iconButton} onClick={() => setOpen(false)} aria-label={t('Close settings')}>
                <CloseIcon />
              </button>
            </div>
            {SECTIONS.map((s) => (
              <section key={s.id} className={styles.section} aria-labelledby={`settings-${s.id}`}>
                <h3 id={`settings-${s.id}`} className={styles.sectionTitle}>
                  {t(s.title)}
                </h3>
                {s.content}
              </section>
            ))}
            {/* Account comes last. */}
            <section className={styles.section} aria-labelledby="settings-account">
              <h3 id="settings-account" className={styles.sectionTitle}>
                {t('Account')}
              </h3>
              <AccountSettings />
            </section>
          </div>
        </div>
      )}
    </>
  );
}
