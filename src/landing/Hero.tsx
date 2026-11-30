'use client';

import { useT } from '@/i18n';
import { HeroVideo } from './HeroVideo';
import { PlayButton } from './PlayButton';
import s from './landing.module.css';

export function Hero() {
  const t = useT();
  return (
    <section className={s.hero} id="top" aria-labelledby="hero-title">
      <HeroVideo />
      <div className={s.wrap}>
        <h1 className={s.tagline} id="hero-title">
          {t('Nothing felled.')}
          <span>{t('Everything grows.')}</span>
        </h1>
        <p className={s.lead}>
          {t(
            'Build a cabin from river driftwood in a misty valley, fill it with houseplants you grow from cuttings, and make friends with a shy otter. Free, cozy, and nothing gets cut down.',
          )}
        </p>
        <div className={s.ctas}>
          <PlayButton />
          <a className={s.btn} href="#gameplay">
            {t('See how it plays')}
          </a>
        </div>
      </div>
    </section>
  );
}
