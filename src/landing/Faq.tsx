'use client';

import { useT } from '@/i18n';
import { FAQ, languageList } from './data';
import s from './landing.module.css';

export function Faq() {
  const t = useT();
  const items = FAQ.map((f) => ({ q: t(f.q), a: t(f.a, { languages: languageList(t('and')) }) }));
  const half = Math.ceil(items.length / 2);
  return (
    <section className={`${s.section} ${s.alt}`} id="faq" aria-labelledby="faq-title">
      <div className={s.wrap}>
        <div className={s.sectionHead}>
          <p className={s.eyebrow}>{t('FAQ')}</p>
          <h2 className={s.h2} id="faq-title">
            {t('Good questions')}
            <span>{t('straight answers')}</span>
          </h2>
        </div>
        {/* Two independent columns, so opening a question only pushes down the ones beneath it. */}
        <div className={s.faq}>
          {[items.slice(0, half), items.slice(half)].map((column, c) => (
            <div key={c} className={s.faqColumn}>
              {column.map((item, i) => (
                <details key={i} className={s.panel}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
