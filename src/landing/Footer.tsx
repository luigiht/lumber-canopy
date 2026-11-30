'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { loadLang, useT } from '@/i18n';
import { LanguageSelect } from '@/ui/ScreenFooter';
import ui from '@/ui/ui.module.css';
import { PlayButton } from './PlayButton';
import s from './landing.module.css';

/** The last call to play, then the footer. */
export function Closing() {
  const t = useT();
  return (
    <section className={s.section} aria-labelledby="closing-title">
      <div className={s.wrap}>
        <div className={`${s.panel} ${s.closing}`}>
          <h2 className={s.h2} id="closing-title">
            {t('The valley is waiting')}
            <span>{t('bring nothing but time')}</span>
          </h2>
          <p className={s.lead}>
            {t('A taxi drops you by the river with two pots, a few cuttings and a handful of seeds. The rest is up to you.')}
          </p>
          <div className={s.ctas}>
            <PlayButton label="Play now" />
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * The logo on the left, the copyright and credit in the centre, and Privacy and the language picker
 * on the right (stacked and centred on narrow screens). The page renders in English; the saved language (or the browser's) is applied once it loads.
 */
export function Footer() {
  const t = useT();
  useEffect(() => loadLang(), []);
  return (
    <footer className={s.footer}>
      <div className={`${s.wrap} ${s.footerInner}`}>
        <a className={s.brand} href="#top" aria-label={t('Lumber & Canopy, back to top')}>
          <Image src="/brand/logo-parchment.svg" alt="Lumber & Canopy" width={702} height={327} />
        </a>
        <p className={`${s.footerMeta} ${s.copyright}`}>
          © {new Date().getFullYear()} Lumber &amp; Canopy. {t('All rights reserved.')} {t('Created by')}{' '}
          <a href="https://www.luigiht.com" target="_blank" rel="noopener">
            Luis Hermosilla
          </a>
          .
        </p>
        <div className={`${s.footerMeta} ${s.footerLinks}`}>
          <Link href="/privacy">{t('Privacy')}</Link>
          <span aria-hidden="true">·</span>
          <LanguageSelect className={ui.footerSelect} />
        </div>
      </div>
    </footer>
  );
}
