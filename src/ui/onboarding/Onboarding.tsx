'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Image from 'next/image';
import { useGame } from '@/game/store';
import { parsePlantItem } from '@/game/items';
import { FRIEND_FEEDS, OTTER_LEVELS, nextLevelAt, otterLevel, otterDisplayName } from '@/game/otter';
import type { SaveState } from '@/game/save';
import { accounts, isEmail, NAME_MAX, PASSWORD_MIN, validateSignUp } from '@/services/account';
import {
  backToStart,
  errorText,
  playWhileUnconfirmed,
  requestPasswordReset,
  signIn,
  signOut,
  signUp,
  startPlaying,
} from '@/game/session';
import { ItemIcon } from '../ItemIcon';
import { bagChips } from '../GameHud';
import { t } from '@/i18n';
import hud from '../hud.module.css';
import ui from '../ui.module.css';
import styles from './onboarding.module.css';

const go = (screen: ReturnType<typeof useGame.getState>['screen']) => useGame.setState({ screen });

function Card({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className={styles.overlay}>
      <div className={`${hud.panel} ${styles.card}`} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

/** Wraps an async submit with a busy flag and a player-safe error message. */
function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

function PasswordField({
  value,
  onChange,
  autoComplete,
  invalid,
}: {
  value: string;
  onChange: (v: string) => void;
  autoComplete: 'new-password' | 'current-password';
  invalid?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <label className={ui.field}>
      {t('Password')}
      <span className={ui.passwordRow}>
        <input
          className={ui.input}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          minLength={autoComplete === 'new-password' ? PASSWORD_MIN : undefined}
          aria-invalid={invalid}
          required
        />
        <button type="button" className={ui.text} onClick={() => setShow(!show)} aria-pressed={show}>
          {show ? t('Hide') : t('Show')}
        </button>
      </span>
      {autoComplete === 'new-password' && <span className={ui.note}>{t('At least {n} characters.', { n: PASSWORD_MIN })}</span>}
    </label>
  );
}

function StartScreen() {
  const local = accounts().mode === 'local';
  return (
    <Card label="Lumber and Canopy">
      <h1 className={styles.title}>
        <Image className={styles.logo} src="/brand/logo-parchment.svg" alt="Lumber & Canopy" width={702} height={327} priority />
      </h1>
      <p className={styles.tagline}>{t('Build a cabin, fill it with plants, and leave the forest as you found it.')}</p>
      <div className={styles.actions}>
        <button className={ui.primary} onClick={() => go('signup')} autoFocus>
          {t('New game')}
        </button>
        <button onClick={() => go('signin')}>{t('Sign in')}</button>
      </div>
      {local && <p className={ui.note}>{t('Offline mode: accounts and saves stay in this browser on this device.')}</p>}
    </Card>
  );
}

function SignUpScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, setError, run } = useSubmit();
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => nameRef.current?.focus(), []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = validateSignUp(name, email, password);
    if (problem) return setError(problem);
    void run(() => signUp(name, email, password));
  };

  return (
    <Card label={t('Create your account')}>
      <h2 className={styles.heading}>{t('Start a new game')}</h2>
      <form onSubmit={submit} noValidate>
        <label className={ui.field}>
          {t('What should we call you?')}
          <input
            ref={nameRef}
            className={ui.input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={NAME_MAX}
            autoComplete="nickname"
            required
          />
        </label>
        <label className={ui.field}>
          {t('Email')}
          <input
            className={ui.input}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            aria-describedby="email-note"
            required
          />
          <span id="email-note" className={ui.note}>
            {t('We’ll only use your email to save your game. No newsletters, no sharing.')}
          </span>
        </label>
        <PasswordField value={password} onChange={setPassword} autoComplete="new-password" />
        {error && (
          <p className={ui.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <button type="submit" className={ui.primary} disabled={busy}>
            {busy ? t('Creating account…') : t('Create account')}
          </button>
        </div>
      </form>
      <div className={styles.footer}>
        <button className={ui.link} onClick={() => go('start')}>
          {t('Back')}
        </button>
        <span>
          {t('Have an account?')}{' '}
          <button className={ui.link} onClick={() => go('signin')}>
            {t('Sign in')}
          </button>
        </span>
      </div>
    </Card>
  );
}

function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, setError, run } = useSubmit();
  const emailRef = useRef<HTMLInputElement>(null);
  useEffect(() => emailRef.current?.focus(), []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!isEmail(email) || !password) return setError(t('Email or password is incorrect.'));
    void run(() => signIn(email, password));
  };

  return (
    <Card label={t('Sign in')}>
      <h2 className={styles.heading}>{t('Welcome back')}</h2>
      <form onSubmit={submit} noValidate>
        <label className={ui.field}>
          {t('Email')}
          <input
            ref={emailRef}
            className={ui.input}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <PasswordField value={password} onChange={setPassword} autoComplete="current-password" invalid={!!error} />
        {error && (
          <p className={ui.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <button type="submit" className={ui.primary} disabled={busy}>
            {busy ? t('Signing in…') : t('Sign in')}
          </button>
        </div>
      </form>
      <div className={styles.footer}>
        <button className={ui.link} onClick={() => go('forgot')}>
          {t('Forgot password?')}
        </button>
        <button className={ui.link} onClick={() => go('signup')}>
          {t('Start a new game instead')}
        </button>
      </div>
    </Card>
  );
}

function ForgotScreen() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, setError, run } = useSubmit();
  const canReset = accounts().canResetPassword;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!isEmail(email)) return setError(t('Please enter a valid email address.'));
    void run(async () => {
      await requestPasswordReset(email);
      setSent(true);
    });
  };

  return (
    <Card label={t('Reset your password')}>
      <h2 className={styles.heading}>{t('Forgot your password?')}</h2>
      {!canReset ? (
        <p className={ui.p}>
          {t(
            'Password reset needs online accounts, which aren’t set up in this version yet. Your saves are kept in this browser; if you can’t sign in, start a new game.',
          )}
        </p>
      ) : sent ? (
        <p className={ui.p} role="status">
          {t('If there’s an account for {email}, we’ve sent it a link to set a new password. Check your inbox.', { email })}
        </p>
      ) : (
        <form onSubmit={submit} noValidate>
          <p className={ui.p}>{t('Enter your email and we’ll send you a link to set a new password.')}</p>
          <label className={ui.field}>
            {t('Email')}
            <input
              className={ui.input}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoFocus
              required
            />
          </label>
          {error && (
            <p className={ui.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.actions}>
            <button type="submit" className={ui.primary} disabled={busy}>
              {busy ? t('Sending…') : t('Send reset link')}
            </button>
          </div>
        </form>
      )}
      <div className={styles.footer}>
        <button className={ui.link} onClick={() => go('signin')}>
          {t('Back to sign in')}
        </button>
      </div>
    </Card>
  );
}

function ConfirmScreen() {
  const email = useGame((s) => s.pendingEmail);
  return (
    <Card label={t('Confirm your email')}>
      <h2 className={styles.heading}>{t('Check your inbox')}</h2>
      <p className={ui.p}>
        {t('We sent a confirmation link to {email}. Once you confirm, sign in to keep your game safe on any device.', {
          email: email ?? '',
        })}
      </p>
      <p className={ui.note}>
        {t('You can play now. Until you confirm and sign in, your progress is saved in this browser, then moves to your account.')}
      </p>
      <div className={styles.actions}>
        <button className={ui.primary} onClick={playWhileUnconfirmed} autoFocus>
          {t('Play now')}
        </button>
        <button onClick={() => go('signin')}>{t('I’ve confirmed: sign in')}</button>
      </div>
      <div className={styles.footer}>
        <button className={ui.link} onClick={backToStart}>
          {t('Back')}
        </button>
      </div>
    </Card>
  );
}

function GoalScreen() {
  const name = useGame((s) => s.playerName);
  const ready = useGame((s) => s.ready);
  return (
    <Card label={t('Your goal')}>
      <h2 className={styles.heading}>{t('Welcome, {name}.', { name: name || t('friend') })}</h2>
      <p className={ui.p}>
        {t('Your goal:')}{' '}
        <strong style={{ fontWeight: 'normal', color: 'var(--amber)' }}>
          {t('build a cabin, fill it with plants, and propagate them to earn improvements, all without hurting the environment.')}
        </strong>
      </p>
      <ol className={styles.steps}>
        <li>
          <span className={styles.stepIcon} aria-hidden="true">
            <ItemIcon icon="hammer" />
          </span>
          <span>
            <strong style={{ fontWeight: 'normal' }}>{t('Build')}</strong> {t('your cabin from reclaimed materials.')}
          </span>
        </li>
        <li>
          <span className={styles.stepIcon} aria-hidden="true">
            <ItemIcon icon="potted" />
          </span>
          <span>
            <strong style={{ fontWeight: 'normal' }}>{t('Fill')}</strong> {t('it with plants.')}
          </span>
        </li>
        <li>
          <span className={styles.stepIcon} aria-hidden="true">
            <ItemIcon icon="sprout" />
          </span>
          <span>
            <strong style={{ fontWeight: 'normal' }}>{t('Propagate')}</strong>{' '}
            {t('plants to earn upgrades, without harming the land.')}
          </span>
        </li>
      </ol>
      <p className={styles.rules}>
        {t(
          'Gather only what nature has let go of: driftwood fished from the river, loose stones, cuttings and seeds. No cutting trees, no harming wildlife. Reuse, recycle and regrow.',
        )}
      </p>
      <div className={styles.actions}>
        <button className={ui.primary} onClick={startPlaying} disabled={!ready} autoFocus>
          {ready ? t('Let’s go') : t('Getting ready…')}
        </button>
      </div>
    </Card>
  );
}

function plantsOwned(save: SaveState) {
  const inBag = Object.entries(save.inventory).reduce((n, [id, c]) => (parsePlantItem(id)?.kind === 'plant' ? n + c : n), 0);
  return save.pots.length + inBag + save.decor.filter(Boolean).length;
}

function otterText(feeds: number, name: string) {
  const level = otterLevel(feeds);
  if (level === 0)
    return feeds === 0
      ? t('Not met yet. {name} lives by the river and loves seeds.', { name })
      : t('Getting to know you: {n} of {max} seeds shared', { n: feeds, max: FRIEND_FEEDS });
  const next = nextLevelAt(feeds);
  const shared = t('{level} · {n} seeds shared', { level: t(OTTER_LEVELS[level - 1].name), n: feeds });
  return next ? `${shared} ${t('(next level at {n})', { n: next })}` : shared;
}

function WelcomeScreen() {
  const name = useGame((s) => s.playerName);
  const save = useGame((s) => s.loaded);
  const ready = useGame((s) => s.ready);
  if (!save) return null;
  return (
    <Card label={t('Your progress')}>
      <h2 className={styles.heading}>{t('Welcome back, {name}.', { name })}</h2>
      <dl className={styles.summary}>
        <dt>{t('Materials')}</dt>
        <dd>
          {bagChips(save.inventory, save.coins).some(([, , n]) => n > 0) ? (
            <span className={styles.tools}>
              {bagChips(save.inventory, save.coins)
                .filter(([, , n]) => n > 0)
                .map(([icon, label, n]) => (
                  <span key={label} className={styles.tool} title={label} aria-label={`${label}: ${n}`}>
                    <ItemIcon icon={icon} /> {n}
                  </span>
                ))}
            </span>
          ) : (
            t('Nothing in your bag right now')
          )}
        </dd>
        <dt>{t('Plants')}</dt>
        <dd>
          {t('{planted} planted · {care} in your care · {display} on display', {
            planted: save.stats.planted,
            care: plantsOwned(save),
            display: save.decor.filter(Boolean).length,
          })}
        </dd>
        <dt>{t('Time played')}</dt>
        <dd>{save.clock.day === 1 ? t('1 day in the valley') : t('{n} days in the valley', { n: save.clock.day })}</dd>
        <dt>{otterDisplayName(save.otter.name)}</dt>
        <dd>{otterText(save.otter.feeds, save.otter.name)}</dd>
      </dl>
      <div className={styles.actions}>
        <button className={ui.primary} onClick={startPlaying} disabled={!ready} autoFocus>
          {ready ? t('Continue') : t('Getting ready…')}
        </button>
      </div>
      <div className={styles.footer}>
        <button className={ui.link} onClick={() => void signOut()}>
          {t('Not you? Sign out')}
        </button>
      </div>
    </Card>
  );
}

/** Everything before play: start, account screens, the goal of the game, or a welcome-back summary. */
export function Onboarding() {
  const screen = useGame((s) => s.screen);
  switch (screen) {
    case 'start':
      return <StartScreen />;
    case 'signup':
      return <SignUpScreen />;
    case 'signin':
      return <SignInScreen />;
    case 'forgot':
      return <ForgotScreen />;
    case 'confirm':
      return <ConfirmScreen />;
    case 'goal':
      return <GoalScreen />;
    case 'welcome':
      return <WelcomeScreen />;
    default:
      return null;
  }
}
