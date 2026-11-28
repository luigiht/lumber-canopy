'use client';

import { LANGUAGES, setLang, t, useLang, type Lang } from '@/i18n';
import ui from './ui.module.css';

/** Language picker: English, Español, Italiano. The choice is kept in this browser. */
export function LanguageSelect({ className }: { className?: string }) {
  const lang = useLang((s) => s.lang);
  return (
    <label className={`${ui.langSelect} ${className ?? ''}`}>
      <span className="visually-hidden">{t('Language')}</span>
      <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t('Language')}>
        {LANGUAGES.map((l) => (
          <option key={l.id} value={l.id}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const Dot = () => (
  <span className={ui.footerDot} aria-hidden="true">
    ·
  </span>
);

/**
 * Along the bottom of the start, account and welcome screens, outside their cards, all in the same
 * small text: the copyright, the credit, Privacy and the language, separated by middle dots.
 */
export function ScreenFooter() {
  return (
    <div className={ui.screenFooter}>
      <span>© {new Date().getFullYear()} Lumber &amp; Canopy</span>
      <Dot />
      <span>
        {t('Created by')}{' '}
        <a className={ui.footerLink} href="https://www.luigiht.com" target="_blank" rel="noopener">
          Luis Hermosilla
        </a>
      </span>
      <Dot />
      <a className={ui.footerLink} href="/privacy" target="_blank" rel="noopener">
        {t('Privacy')}
      </a>
      <Dot />
      <LanguageSelect className={ui.footerSelect} />
    </div>
  );
}
