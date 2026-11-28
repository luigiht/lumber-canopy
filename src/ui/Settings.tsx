'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { SPEEDS, useGame } from '@/game/store';
import { setDisplay } from '@/game/display';
import { checkEmailConfirmed, deleteAccount, errorText, resendConfirmation, signOut } from '@/game/session';
import { timeAgo } from './GameHud';
import { accounts } from '@/services/account';
import styles from './hud.module.css';
import ui from './ui.module.css';
import { ItemIcon } from './ItemIcon';

interface Section {
  id: string;
  title: string;
  content: ReactNode;
}

/** A labelled row inside a settings section. */
export function SettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.settingRow}>
      <span className={styles.settingLabel}>{label}</span>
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
        <div className={styles.segmented} role="group" aria-label="Time speed">
          {SPEEDS.map((s, i) => (
            <button
              key={s.label}
              className={i === speedIndex ? styles.active : undefined}
              aria-pressed={i === speedIndex}
              aria-label={i === 0 ? 'Pause time' : `Speed ${s.label}`}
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
      <SettingRow label={`Time of day · ${formatHour(hour)}`}>
        <input
          className={styles.slider}
          type="range"
          min={0}
          max={24}
          step={0.05}
          value={hour}
          aria-label="Time of day"
          onChange={(e) => engine?.setHour(Number(e.target.value))}
        />
      </SettingRow>
    </>
  );
}

/** Every way to control the game, shown in the Controls section. */
const CONTROLS: { keys: string[]; action: string }[] = [
  { keys: ['Click', 'Tap'], action: 'Walk there' },
  { keys: ['Click a marker'], action: 'Walk to it and use it' },
  { keys: ['1', '2', '3'], action: 'Hammer, fishing rod, pickaxe' },
  { keys: ['I'], action: 'Inventory' },
  { keys: ['P'], action: 'Plants' },
  { keys: ['Space'], action: 'Reel in while fishing' },
  { keys: ['H'], action: 'Hide or show the UI (for screenshots)' },
  { keys: ['Drag'], action: 'Rotate the view (snaps to quarter turns)' },
  { keys: ['Q', 'E'], action: 'Rotate left or right' },
  { keys: ['Scroll', 'Pinch'], action: 'Zoom' },
  { keys: ['+', '-'], action: 'Zoom in or out' },
  { keys: ['W', 'A', 'S', 'D'], action: 'Pan (arrow keys work too)' },
  { keys: ['Right-drag', 'Two fingers'], action: 'Pan' },
  { keys: ['Esc'], action: 'Close a panel or stop fishing' },
];

const TEXT_SIZES = [
  { label: '100%', value: 1 },
  { label: '115%', value: 1.15 },
  { label: '130%', value: 1.3 },
];

function DisplaySettings() {
  const display = useGame((s) => s.display);
  return (
    <>
      <SettingRow label={`Brightness · ${Math.round(display.brightness * 100)}%`}>
        <input
          className={styles.slider}
          type="range"
          min={0.7}
          max={1.4}
          step={0.05}
          value={display.brightness}
          aria-label="Brightness"
          onChange={(e) => setDisplay({ brightness: Number(e.target.value) })}
        />
      </SettingRow>
      <SettingRow label="Text size">
        <div className={styles.segmented} role="group" aria-label="Text size">
          {TEXT_SIZES.map((t) => (
            <button
              key={t.label}
              className={display.textScale === t.value ? styles.active : undefined}
              aria-pressed={display.textScale === t.value}
              onClick={() => setDisplay({ textScale: t.value })}
            >
              {t.label}
            </button>
          ))}
        </div>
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
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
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
      setMessage({ text: `We sent a new confirmation link to ${email}. Check your spam folder too.`, tone: 'good' });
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
          ? { text: 'Your email is confirmed.', tone: 'good' }
          : {
              text:
                needsPassword && !password
                  ? 'Not confirmed in this browser yet. If you used the link elsewhere, enter your password to check.'
                  : 'Not confirmed yet. Open the link in the email we sent, then check again.',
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
                Password (to check after confirming on another device)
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
              {busy === 'check' ? 'Checking…' : 'Check again'}
            </button>
            <button className={ui.text} onClick={() => void resend()} disabled={!!busy || cooldown > 0}>
              {busy === 'resend' ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend email'}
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
  const where =
    lastSave?.where === 'account'
      ? 'to your account, so you can carry on from any device'
      : 'in this browser only';
  return (
    <p className={ui.note} aria-live="polite">
        {saving === 'saving'
          ? 'Saving…'
          : saving === 'offline' && lastSave
            ? `You’re offline. Saved ${timeAgo(lastSave.at, now)} in this browser; it syncs to your account as soon as you’re back online.`
          : lastSave
            ? `Saved ${timeAgo(lastSave.at, now)} (${new Date(lastSave.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}) ${where}.`
            : 'Not saved yet.'}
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
        {unconfirmed && <span className={ui.warn}> (Not confirmed)</span>}
      </p>
      {pendingEmail && !account && (
        <p className={ui.note}>
          Waiting for you to confirm {pendingEmail}. Your game is saved in this browser until you sign in.
        </p>
      )}
      <EmailStatus />
      <SaveStatus />
      {local && <p className={ui.note}>Offline mode: your account and saves are kept in this browser.</p>}
      {saving === 'error' && (
        <p className={`${ui.note} ${ui.warn}`}>Couldn’t reach your account, so the game is saved in this browser for now. We’ll keep trying.</p>
      )}
      <div className={ui.row}>
        {signedUp && (
          <>
            <button className={ui.text} onClick={() => void signOut()}>
              Log out
            </button>
            {!confirming && (
              <button className={ui.text} onClick={() => setConfirming(true)}>
                Delete account
              </button>
            )}
          </>
        )}
        {/* Same lettering as the buttons, without the wooden background; pushed to the right. */}
        <a className={ui.plainLink} href="/privacy" target="_blank" rel="noopener">
          Privacy
        </a>
      </div>
      {confirming && (
        <div className={ui.card} role="alertdialog" aria-label="Delete account">
          <p className={ui.p}>
            {account
              ? 'Delete your account, profile and all your progress? This can’t be undone.'
              : 'Delete the progress saved in this browser? This can’t be undone. Your email isn’t confirmed yet, so there’s no account online to remove: to remove the sign-up itself, confirm your email, sign in and delete it here.'}
          </p>
          {error && <p className={ui.error}>{error}</p>}
          <div className={ui.row}>
            <button className={ui.text} onClick={() => void remove()} disabled={busy}>
              {busy ? 'Deleting…' : 'Yes, delete everything'}
            </button>
            <button className={`${ui.text} ${ui.primary}`} onClick={() => setConfirming(false)} disabled={busy}>
              Keep my account
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function ControlsHelp() {
  return (
    <dl className={styles.controls}>
      {CONTROLS.map((c) => (
        <div key={c.action} className={styles.controlRow}>
          <dt className={styles.keys}>
            {c.keys.map((k) => (
              <kbd key={k} className={styles.key}>
                {k}
              </kbd>
            ))}
          </dt>
          <dd className={styles.action}>{c.action}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Settings sections, in display order. Add new groups of options here. */
const SECTIONS: Section[] = [
  { id: 'time', title: 'Time', content: <TimeSettings /> },
  { id: 'display', title: 'Display', content: <DisplaySettings /> },
  { id: 'controls', title: 'Controls', content: <ControlsHelp /> },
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
        aria-label="Settings"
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
                Settings
              </h2>
              <button className={styles.iconButton} onClick={() => setOpen(false)} aria-label="Close settings">
                <CloseIcon />
              </button>
            </div>
            {SECTIONS.map((s) => (
              <section key={s.id} className={styles.section} aria-labelledby={`settings-${s.id}`}>
                <h3 id={`settings-${s.id}`} className={styles.sectionTitle}>
                  {s.title}
                </h3>
                {s.content}
              </section>
            ))}
            {/* Account comes last. */}
            <section className={styles.section} aria-labelledby="settings-account">
              <h3 id="settings-account" className={styles.sectionTitle}>
                Account
              </h3>
              <AccountSettings />
            </section>
          </div>
        </div>
      )}
    </>
  );
}
