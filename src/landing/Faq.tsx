import { LANGUAGES } from '@/i18n';
import s from './landing.module.css';

const languages = LANGUAGES.map((l) => l.label);
const languageList = `${languages.slice(0, -1).join(', ')} and ${languages[languages.length - 1]}`;

/** Questions and answers, shared with the page's FAQ structured data. */
export const FAQ = [
  {
    q: 'Is it free?',
    a: 'Yes. Lumber & Canopy is free to play in your browser, with nothing to download or install.',
  },
  {
    q: 'Do I need an account?',
    a: 'You create one when you start, with a name, an email and a password, so your game is saved and you can carry on from any device. Your email is only used to save your game.',
  },
  {
    q: 'Does it work on my phone?',
    a: 'Yes. Tap to walk, pinch to zoom and drag to turn the view. Every action has an on-screen button, and the layout adapts to small screens in portrait or landscape.',
  },
  {
    q: 'Will I lose my progress?',
    a: 'No. The game saves on its own a moment after every change, and every few seconds as you play. If your connection drops, it keeps saving in your browser and syncs as soon as you are back online.',
  },
  {
    q: 'Is anything cut down?',
    a: 'Never. The cabin is built from driftwood, scrap and rope fished out of the river and loose stones it leaves behind. No trees are felled and no fish are caught: the rod only ever brings up debris.',
  },
  {
    q: 'Which languages can I play in?',
    a: `${languageList}. Change it from the start screen or in Settings at any time.`,
  },
];

export function Faq() {
  return (
    <section className={`${s.section} ${s.alt}`} id="faq" aria-labelledby="faq-title">
      <div className={s.wrap}>
        <div className={s.sectionHead}>
          <p className={s.eyebrow}>FAQ</p>
          <h2 className={s.h2} id="faq-title">
            Good questions
            <span>straight answers</span>
          </h2>
        </div>
        {/* Two independent columns, so opening a question only pushes down the ones beneath it. */}
        <div className={s.faq}>
          {[FAQ.slice(0, Math.ceil(FAQ.length / 2)), FAQ.slice(Math.ceil(FAQ.length / 2))].map((column, c) => (
            <div key={c} className={s.faqColumn}>
              {column.map((item) => (
                <details key={item.q} className={s.panel}>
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
